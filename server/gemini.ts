import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GoogleGenAI, Type, type Schema } from '@google/genai';

const PRIMARY_MODEL = 'gemini-3.5-flash';
const FALLBACK_MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isNotFoundModelError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes('404') ||
    message.includes('NOT_FOUND') ||
    message.toLowerCase().includes('not found') ||
    message.toLowerCase().includes('is not supported')
  );
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>
) {
  try {
    return await ai.models.generateContent({
      model: PRIMARY_MODEL,
      ...params,
    });
  } catch (err) {
    if (isNotFoundModelError(err)) {
      return await ai.models.generateContent({
        model: FALLBACK_MODEL,
        ...params,
      });
    }
    throw err;
  }
}

export interface UploadedPdfRef {
  fileUri?: string;
  mimeType: string;
  inlineBase64?: string;
}

export async function preparePdfForGemini(
  buffer: Buffer,
  displayName: string
): Promise<UploadedPdfRef> {
  const ai = getAiClient();
  const safeDir = path.join(os.tmpdir(), 'axiom-pdf-uploads');
  await fs.mkdir(safeDir, { recursive: true });
  const tempFileName = `${crypto.randomUUID()}.pdf`;
  const tempPath = path.resolve(safeDir, tempFileName);

  if (!tempPath.startsWith(safeDir + path.sep)) {
    throw new Error('Invalid temporary file path.');
  }

  try {
    await fs.writeFile(tempPath, buffer);
    const uploaded = await ai.files.upload({
      file: tempPath,
      config: {
        mimeType: 'application/pdf',
        displayName: displayName.slice(0, 120),
      },
    });

    let fileInfo = uploaded;
    let attempts = 0;
    while (fileInfo.state === 'PROCESSING' && attempts < 15) {
      await new Promise((r) => setTimeout(r, 1000));
      if (fileInfo.name) {
        fileInfo = await ai.files.get({ name: fileInfo.name });
      }
      attempts += 1;
    }

    if (fileInfo.state === 'FAILED') {
      throw new Error('Gemini File API failed to process the uploaded PDF.');
    }

    if (fileInfo.uri) {
      return {
        fileUri: fileInfo.uri,
        mimeType: 'application/pdf',
      };
    }
  } catch (err) {
    if (buffer.byteLength <= 18 * 1024 * 1024) {
      return {
        mimeType: 'application/pdf',
        inlineBase64: buffer.toString('base64'),
      };
    }
    throw err;
  } finally {
    await fs.unlink(tempPath).catch(() => {});
  }

  return {
    mimeType: 'application/pdf',
    inlineBase64: buffer.toString('base64'),
  };
}

const chapterExtractionSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    documentTitle: {
      type: Type.STRING,
      description: 'Clean concise title of the textbook, syllabus, or study notes PDF.',
    },
    chapters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          chapterNumber: {
            type: Type.STRING,
            description: 'Chapter or unit index such as "01", "1.2", or "Unit 3".',
          },
          title: {
            type: Type.STRING,
            description: 'Clear title of the chapter or study unit.',
          },
          subtopics: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 to 6 concrete subtopics covered in this chapter.',
          },
          subjectDomain: {
            type: Type.STRING,
            description: 'Subject domain e.g. Chemistry, Physics, Calculus, Biology, Linear Algebra.',
          },
        },
        required: ['chapterNumber', 'title', 'subtopics', 'subjectDomain'],
      },
    },
  },
  required: ['documentTitle', 'chapters'],
};

export async function extractChaptersFromPdf(
  pdfRef: UploadedPdfRef,
  fallbackFileName: string
) {
  const ai = getAiClient();

  const pdfPart = pdfRef.fileUri
    ? { fileData: { fileUri: pdfRef.fileUri, mimeType: pdfRef.mimeType } }
    : { inlineData: { mimeType: pdfRef.mimeType, data: pdfRef.inlineBase64 ?? '' } };

  const response = await generateWithModelFallback(ai, {
    contents: {
      parts: [
        pdfPart,
        {
          text: `Analyze this uploaded study PDF (${fallbackFileName}). Extract the document title and a structured list of chapters or major study units in logical study order. For each chapter, provide chapterNumber, title, 3-6 specific subtopics, and subjectDomain.`,
        },
      ],
    },
    config: {
      systemInstruction:
        'You are an academic curriculum parser. Extract accurate, exam-focused chapter outlines directly from the uploaded PDF. Never invent chapters that are absent from the document; if the PDF is a single-topic note packet, break it into 2-5 logical concept units.',
      responseMimeType: 'application/json',
      responseSchema: chapterExtractionSchema,
    },
  });

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}

const chapterStudySchema: Schema = {
  type: Type.OBJECT,
  properties: {
    summaryMarkdown: {
      type: Type.STRING,
      description:
        'Core concept breakdown in crisp Markdown with KaTeX math ($...$ inline, $$...$$ block) directly explaining how the 3D visual metaphor maps to exam principles.',
    },
    misconceptions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          examTrap: { type: Type.STRING },
          realityAndWhy: { type: Type.STRING },
        },
        required: ['id', 'title', 'examTrap', 'realityAndWhy'],
      },
    },
    examTricks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          formulaLatex: { type: Type.STRING },
          condition: { type: Type.STRING },
          shortcut: { type: Type.STRING },
          unitTrap: { type: Type.STRING },
        },
        required: ['id', 'title', 'condition', 'shortcut'],
      },
    },
    sceneGraph: {
      type: Type.OBJECT,
      properties: {
        conceptTitle: { type: Type.STRING },
        visualMetaphor: { type: Type.STRING },
        cameraPosition: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
        },
        parameters: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              label: { type: Type.STRING },
              min: { type: Type.NUMBER },
              max: { type: Type.NUMBER },
              step: { type: Type.NUMBER },
              defaultValue: { type: Type.NUMBER },
              unit: { type: Type.STRING },
            },
            required: ['id', 'label', 'min', 'max', 'step', 'defaultValue', 'unit'],
          },
        },
        objects: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              type: {
                type: Type.STRING,
                description:
                  'One of: sphere, box, cylinder, cone, torus, arrow, particleCluster, wave, plane',
              },
              label: { type: Type.STRING },
              sublabel: { type: Type.STRING },
              color: { type: Type.STRING },
              highlightColor: { type: Type.STRING },
              position: {
                type: Type.ARRAY,
                items: { type: Type.NUMBER },
              },
              rotation: {
                type: Type.ARRAY,
                items: { type: Type.NUMBER },
              },
              scale: {
                type: Type.ARRAY,
                items: { type: Type.NUMBER },
              },
              countExpression: { type: Type.STRING },
              positionExpression: {
                type: Type.OBJECT,
                properties: {
                  x: { type: Type.STRING },
                  y: { type: Type.STRING },
                  z: { type: Type.STRING },
                },
              },
              scaleExpression: {
                type: Type.OBJECT,
                properties: {
                  x: { type: Type.STRING },
                  y: { type: Type.STRING },
                  z: { type: Type.STRING },
                },
              },
              opacityExpression: { type: Type.STRING },
              highlightCondition: { type: Type.STRING },
              animationMode: {
                type: Type.STRING,
                description:
                  'One of: static, orbit, oscillate, flowBetween, collideAndCombine, vectorArrow',
              },
              targetPosition: {
                type: Type.ARRAY,
                items: { type: Type.NUMBER },
              },
              moleculeAtoms: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    offset: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    radius: { type: Type.NUMBER },
                    color: { type: Type.STRING },
                  },
                  required: ['offset', 'radius', 'color'],
                },
              },
            },
            required: ['id', 'type', 'label', 'color', 'position', 'scale', 'animationMode'],
          },
        },
        connections: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              fromId: { type: Type.STRING },
              toId: { type: Type.STRING },
              label: { type: Type.STRING },
              style: { type: Type.STRING, description: 'One of: arrow, bond, flow' },
              color: { type: Type.STRING },
              activeExpression: { type: Type.STRING },
            },
            required: ['id', 'fromId', 'toId', 'label', 'style'],
          },
        },
        liveFormulas: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              label: { type: Type.STRING },
              expression: { type: Type.STRING },
              unit: { type: Type.STRING },
              statusExpression: {
                type: Type.STRING,
                description:
                  'Expression returning "target", "trap", or "neutral" based on parameter values.',
              },
            },
            required: ['id', 'label', 'expression'],
          },
        },
      },
      required: [
        'conceptTitle',
        'visualMetaphor',
        'parameters',
        'objects',
        'connections',
        'liveFormulas',
      ],
    },
  },
  required: ['summaryMarkdown', 'misconceptions', 'examTricks', 'sceneGraph'],
};

export async function generateChapterStudyGuide(input: {
  pdfRef?: UploadedPdfRef;
  documentTitle: string;
  chapterNumber: string;
  chapterTitle: string;
  subtopics: string[];
  subjectDomain: string;
}) {
  const ai = getAiClient();

  const parts: Array<Record<string, unknown>> = [];
  if (input.pdfRef) {
    if (input.pdfRef.fileUri) {
      parts.push({
        fileData: { fileUri: input.pdfRef.fileUri, mimeType: input.pdfRef.mimeType },
      });
    } else if (input.pdfRef.inlineBase64) {
      parts.push({
        inlineData: { mimeType: input.pdfRef.mimeType, data: input.pdfRef.inlineBase64 },
      });
    }
  }

  parts.push({
    text: `Generate an interactive 3D exam study guide for:
Document: ${input.documentTitle}
Chapter ${input.chapterNumber}: ${input.chapterTitle}
Domain: ${input.subjectDomain}
Subtopics: ${input.subtopics.join(', ')}

Design a declarative 3D SceneGraph specifically tailored to this exact topic:
1. Create 2 to 4 meaningful interactive parameters (camelCase alphanumeric ids like "molesA", "velocity", "angleDeg", "concentration").
2. Create 4 to 8 3D objects positioned within [-6, 6] on X/Z and [0, 4] on Y using accurate primitive types (sphere, box, cylinder, cone, torus, arrow, particleCluster, wave, plane) and valid hex colors (#60a5fa, #34d399, #f87171, #e5e7eb, #9ca3af).
3. Use valid JavaScript-style math expressions referencing ONLY the declared parameter ids and Math.* functions (e.g. Math.min, Math.max, Math.floor, Math.sin, Math.cos, Math.sqrt, Math.abs) plus ternary expressions for countExpression, scaleExpression, positionExpression, highlightCondition, and liveFormulas.
4. Keep summaryMarkdown crisp with KaTeX math ($...$ and $$...$$), include 2-3 sharp Exam Trap vs Reality & Why misconceptions, and 3-4 Exam Tips & Formula Playbook items.`,
  });

  const response = await generateWithModelFallback(ai, {
    contents: { parts },
    config: {
      systemInstruction:
        'You are an expert STEM educator and 3D scientific simulation designer. Output strictly valid JSON conforming to the schema. Ensure every expression in sceneGraph uses only the declared parameter IDs, arithmetic, comparisons, ternary operators, and Math.* functions so it evaluates deterministically at 60 FPS.',
      responseMimeType: 'application/json',
      responseSchema: chapterStudySchema,
    },
  });

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}

export async function generateTutorReply(input: {
  documentTitle: string;
  chapterTitle: string;
  summaryMarkdown: string;
  misconceptions: Array<{ title: string; examTrap: string; realityAndWhy: string }>;
  sliderValues: Record<string, number>;
  liveTelemetry: Array<{ label: string; value: string; unit?: string }>;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
}) {
  const ai = getAiClient();

  const stateSummary = Object.entries(input.sliderValues)
    .map(([k, v]) => `${k} = ${v}`)
    .join(', ');
  const telemetrySummary = input.liveTelemetry
    .map((t) => `${t.label}: ${t.value}${t.unit ? ` ${t.unit}` : ''}`)
    .join(' | ');

  const systemInstruction = `You are Axiom, a sharp, concise exam study tutor.
Active Document: ${input.documentTitle}
Active Chapter: ${input.chapterTitle}

Chapter Core Summary:
${input.summaryMarkdown.slice(0, 3500)}

Key Exam Traps:
${input.misconceptions.map((m) => `- ${m.title}: Trap="${m.examTrap}" | Reality="${m.realityAndWhy}"`).join('\n')}

LIVE 3D SIMULATION STATE RIGHT NOW:
Sliders: ${stateSummary || 'None'}
Live Calculated Readouts: ${telemetrySummary || 'None'}

Instructions:
- Directly reference the student's current 3D slider values and live readouts when answering.
- Use KaTeX math notation ($...$ inline, $$...$$ display) for equations, formulas, and units.
- Be concise, rigorous, and exam-focused. Highlight potential exam traps or limiting conditions without fluff or emojis.`;

  const historyLines = input.messages
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
    .join('\n\n');

  const response = await generateWithModelFallback(ai, {
    contents: historyLines,
    config: {
      systemInstruction,
    },
  });

  return (response.text ?? '').trim();
}
