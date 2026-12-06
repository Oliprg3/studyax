import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import {
  extractChaptersFromPdf,
  generateChapterStudyGuide,
  generateTutorReply,
  preparePdfForGemini,
  type UploadedPdfRef,
} from './server/gemini.ts';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '30mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime =
      file.mimetype === 'application/pdf' ||
      file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdfMime) {
      cb(new Error('Only PDF files are supported.'));
      return;
    }
    cb(null, true);
  },
});

const uploadedPdfCache = new Map<string, UploadedPdfRef>();

function isValidPdfHeader(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

function getHttpErrorDetails(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Check your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('400')) {
    return { status: 400, message: `Gemini API request error: ${raw}` };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait briefly and try again.',
    };
  }
  return { status: 500, message: raw || 'Unexpected server error.' };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/pdf/chapters', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please select a PDF file to upload.' });
      return;
    }
    if (!isValidPdfHeader(req.file.buffer)) {
      res.status(400).json({ error: 'Uploaded file is not a valid PDF document.' });
      return;
    }

    const pdfRef = await preparePdfForGemini(req.file.buffer, req.file.originalname);
    const extracted = await extractChaptersFromPdf(pdfRef, req.file.originalname);

    const cacheKey = pdfRef.fileUri ?? `inline-${Date.now()}`;
    uploadedPdfCache.set(cacheKey, pdfRef);

    res.json({
      serverFileUri: cacheKey,
      documentTitle: extracted.documentTitle || req.file.originalname.replace(/\.pdf$/i, ''),
      chapters: Array.isArray(extracted.chapters) ? extracted.chapters : [],
    });
  } catch (err) {
    const details = getHttpErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

app.post('/api/chapter/generate', async (req, res) => {
  try {
    const {
      serverFileUri,
      pdfBase64,
      documentTitle,
      chapterNumber,
      chapterTitle,
      subtopics,
      subjectDomain,
    } = req.body ?? {};

    if (!chapterTitle || typeof chapterTitle !== 'string') {
      res.status(400).json({ error: 'chapterTitle is required.' });
      return;
    }

    let pdfRef: UploadedPdfRef | undefined =
      typeof serverFileUri === 'string' ? uploadedPdfCache.get(serverFileUri) : undefined;

    if (!pdfRef && typeof pdfBase64 === 'string' && pdfBase64.length > 0) {
      pdfRef = {
        mimeType: 'application/pdf',
        inlineBase64: pdfBase64,
      };
    }

    const payload = await generateChapterStudyGuide({
      pdfRef,
      documentTitle: String(documentTitle || 'Study Notes'),
      chapterNumber: String(chapterNumber || '01'),
      chapterTitle,
      subtopics: Array.isArray(subtopics) ? subtopics.map(String) : [],
      subjectDomain: String(subjectDomain || 'STEM'),
    });

    res.json(payload);
  } catch (err) {
    const details = getHttpErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

app.post('/api/tutor/chat', async (req, res) => {
  try {
    const {
      documentTitle,
      chapterTitle,
      summaryMarkdown,
      misconceptions,
      sliderValues,
      liveTelemetry,
      messages,
    } = req.body ?? {};

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'At least one message is required.' });
      return;
    }

    const reply = await generateTutorReply({
      documentTitle: String(documentTitle || 'Study Document'),
      chapterTitle: String(chapterTitle || 'Active Chapter'),
      summaryMarkdown: String(summaryMarkdown || ''),
      misconceptions: Array.isArray(misconceptions) ? misconceptions : [],
      sliderValues:
        sliderValues && typeof sliderValues === 'object' ? sliderValues : {},
      liveTelemetry: Array.isArray(liveTelemetry) ? liveTelemetry : [],
      messages,
    });

    res.json({ reply });
  } catch (err) {
    const details = getHttpErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const details = getHttpErrorDetails(err);
  res.status(details.status).json({ error: details.message });
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Axiom server listening on http://localhost:${PORT}`);
  });
}

startServer();
