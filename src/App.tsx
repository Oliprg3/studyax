import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Columns2,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { LeftSidebar } from './components/LeftSidebar';
import { SceneLab3D } from './components/SceneLab3D';
import { StudyNotesPane } from './components/StudyNotesPane';
import { TutorDrawer } from './components/TutorDrawer';
import {
  DEMO_CHAPTER_ID,
  DEMO_CHAPTER_PAYLOAD,
  DEMO_DOCUMENT_ID,
  DEMO_INITIAL_MESSAGES,
  DEMO_STUDY_DOCUMENT,
} from './data/demoChapter';
import type {
  ChapterNode,
  ChapterStudyPayload,
  StudyDocument,
  TutorMessage,
  WorkspaceLayoutMode,
} from './types/study';
import { computeLiveTelemetry } from './utils/mathEvaluator';
import {
  deleteDocumentAssets,
  loadChapterMessages,
  loadChapterPayload,
  loadPdfBase64,
  loadSavedDocuments,
  loadWorkspacePrefs,
  saveChapterMessages,
  saveChapterPayload,
  saveDocuments,
  savePdfBase64,
  saveWorkspacePrefs,
} from './utils/storage';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Failed to read PDF file.'));
    reader.readAsDataURL(file);
  });
}

function getDefaultSliders(payload: ChapterStudyPayload | null): Record<string, number> {
  if (!payload) return {};
  const next: Record<string, number> = {};
  for (const param of payload.sceneGraph.parameters) {
    next[param.id] = param.defaultValue;
  }
  return next;
}

export default function App() {
  const initialDocs = useMemo<StudyDocument[]>(() => {
    const saved = loadSavedDocuments();
    if (saved && saved.length > 0) {
      return saved;
    }
    return [DEMO_STUDY_DOCUMENT];
  }, []);

  const initialPrefs = useMemo(() => loadWorkspacePrefs(), []);

  const [documents, setDocuments] = useState<StudyDocument[]>(initialDocs);
  const [activeDocId, setActiveDocId] = useState<string>(() => {
    const target = initialPrefs?.activeDocId;
    if (target && initialDocs.some((d) => d.id === target)) return target;
    return DEMO_DOCUMENT_ID;
  });
  const [activeChapterId, setActiveChapterId] = useState<string>(() => {
    const doc = initialDocs.find(
      (d) => d.id === (initialPrefs?.activeDocId ?? DEMO_DOCUMENT_ID)
    );
    const target = initialPrefs?.activeChapterId;
    if (doc && target && doc.chapters.some((c) => c.id === target)) return target;
    return doc?.chapters[0]?.id ?? DEMO_CHAPTER_ID;
  });

  const [leftOpen, setLeftOpen] = useState<boolean>(
    initialPrefs?.leftOpen ?? true
  );
  const [rightOpen, setRightOpen] = useState<boolean>(
    initialPrefs?.rightOpen ?? true
  );
  const [layoutMode, setLayoutMode] = useState<WorkspaceLayoutMode>(
    initialPrefs?.layoutMode ?? 'split'
  );
  const [splitRatio, setSplitRatio] = useState<number>(
    initialPrefs?.splitRatio ?? 52
  );

  const [chapterPayload, setChapterPayload] = useState<ChapterStudyPayload | null>(
    activeDocId === DEMO_DOCUMENT_ID && activeChapterId === DEMO_CHAPTER_ID
      ? DEMO_CHAPTER_PAYLOAD
      : null
  );
  const [isLoadingChapter, setIsLoadingChapter] = useState(false);
  const [chapterError, setChapterError] = useState<string | null>(null);

  const [sliderValues, setSliderValues] = useState<Record<string, number>>(() =>
    activeDocId === DEMO_DOCUMENT_ID && activeChapterId === DEMO_CHAPTER_ID
      ? getDefaultSliders(DEMO_CHAPTER_PAYLOAD)
      : {}
  );

  const [messages, setMessages] = useState<TutorMessage[]>(
    activeDocId === DEMO_DOCUMENT_ID && activeChapterId === DEMO_CHAPTER_ID
      ? DEMO_INITIAL_MESSAGES
      : []
  );
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const centerContainerRef = useRef<HTMLDivElement>(null);
  const isResizingRef = useRef(false);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) ?? documents[0],
    [documents, activeDocId]
  );

  const activeChapter = useMemo<ChapterNode>(
    () =>
      activeDoc?.chapters.find((c) => c.id === activeChapterId) ??
      activeDoc?.chapters[0] ??
      DEMO_STUDY_DOCUMENT.chapters[0],
    [activeDoc, activeChapterId]
  );

  useEffect(() => {
    saveDocuments(documents);
  }, [documents]);

  useEffect(() => {
    saveWorkspacePrefs({
      activeDocId,
      activeChapterId,
      leftOpen,
      rightOpen,
      layoutMode,
      splitRatio,
    });
  }, [activeDocId, activeChapterId, leftOpen, rightOpen, layoutMode, splitRatio]);

  // Keyboard shortcuts `[` and `]`
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTyping) return;
      if (e.key === '[') {
        e.preventDefault();
        setLeftOpen((prev) => !prev);
      } else if (e.key === ']') {
        e.preventDefault();
        setRightOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Resizable split drag handling
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current || !centerContainerRef.current) return;
      const rect = centerContainerRef.current.getBoundingClientRect();
      if (rect.height <= 0) return;
      const pct = ((e.clientY - rect.top) / rect.height) * 100;
      setSplitRatio(Math.min(75, Math.max(25, Math.round(pct * 10) / 10)));
    };
    const onMouseUp = () => {
      isResizingRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const fetchAndCacheChapter = useCallback(
    async (doc: StudyDocument, chapter: ChapterNode, forceRefresh = false) => {
      setChapterError(null);

      if (
        !forceRefresh &&
        doc.id === DEMO_DOCUMENT_ID &&
        chapter.id === DEMO_CHAPTER_ID
      ) {
        setChapterPayload(DEMO_CHAPTER_PAYLOAD);
        setSliderValues(getDefaultSliders(DEMO_CHAPTER_PAYLOAD));
        const cachedMsgs = await loadChapterMessages(doc.id, chapter.id);
        setMessages(cachedMsgs ?? DEMO_INITIAL_MESSAGES);
        return;
      }

      if (!forceRefresh) {
        const cachedPayload = await loadChapterPayload(doc.id, chapter.id);
        if (cachedPayload) {
          setChapterPayload(cachedPayload);
          setSliderValues(getDefaultSliders(cachedPayload));
          const cachedMsgs = await loadChapterMessages(doc.id, chapter.id);
          setMessages(cachedMsgs ?? []);
          return;
        }
      }

      setIsLoadingChapter(true);
      setChapterPayload(null);
      try {
        const pdfBase64 = !doc.isDemo ? await loadPdfBase64(doc.id) : null;
        const resp = await fetch('/api/chapter/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serverFileUri: doc.serverFileUri,
            pdfBase64,
            documentTitle: doc.documentTitle,
            chapterNumber: chapter.chapterNumber,
            chapterTitle: chapter.title,
            subtopics: chapter.subtopics,
            subjectDomain: chapter.subjectDomain,
          }),
        });

        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Failed to generate chapter study guide.');
        }

        const payload: ChapterStudyPayload = {
          chapterId: chapter.id,
          summaryMarkdown: data.summaryMarkdown,
          misconceptions: Array.isArray(data.misconceptions)
            ? data.misconceptions
            : [],
          examTricks: Array.isArray(data.examTricks) ? data.examTricks : [],
          sceneGraph: data.sceneGraph,
        };

        await saveChapterPayload(doc.id, chapter.id, payload);
        setChapterPayload(payload);
        setSliderValues(getDefaultSliders(payload));

        const cachedMsgs = await loadChapterMessages(doc.id, chapter.id);
        setMessages(cachedMsgs ?? []);
      } catch (err) {
        setChapterError(
          err instanceof Error
            ? err.message
            : 'Unable to generate chapter content.'
        );
      } finally {
        setIsLoadingChapter(false);
      }
    },
    []
  );

  const loadedKeyRef = useRef<string>(
    activeDocId === DEMO_DOCUMENT_ID && activeChapterId === DEMO_CHAPTER_ID
      ? `${DEMO_DOCUMENT_ID}:${DEMO_CHAPTER_ID}`
      : ''
  );

  // Sync active chapter payload on mount or selection change
  useEffect(() => {
    if (!activeDoc || !activeChapter) return;
    const key = `${activeDoc.id}:${activeChapter.id}`;
    if (loadedKeyRef.current === key && chapterPayload) return;
    loadedKeyRef.current = key;
    fetchAndCacheChapter(activeDoc, activeChapter, false);
  }, [activeDoc, activeChapter, chapterPayload, fetchAndCacheChapter]);

  const handleSelectChapter = (docId: string, chapterId: string) => {
    setActiveDocId(docId);
    setActiveChapterId(chapterId);
    setChatError(null);
  };

  const handleToggleChapterComplete = (docId: string, chapterId: string) => {
    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id !== docId) return doc;
        return {
          ...doc,
          chapters: doc.chapters.map((ch) =>
            ch.id === chapterId ? { ...ch, completed: !ch.completed } : ch
          ),
        };
      })
    );
  };

  const handleUploadPdf = async (file: File) => {
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setUploadError('Please upload a valid .pdf file.');
      return;
    }

    setIsUploadingPdf(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append('pdf', file);

      const resp = await fetch('/api/pdf/chapters', {
        method: 'POST',
        body: formData,
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'PDF chapter extraction failed.');
      }

      const newDocId = `doc-${Date.now()}`;
      const rawChapters = Array.isArray(data.chapters) ? data.chapters : [];
      if (rawChapters.length === 0) {
        throw new Error('No chapters could be extracted from this PDF.');
      }

      const newDoc: StudyDocument = {
        id: newDocId,
        documentTitle: data.documentTitle || file.name.replace(/\.pdf$/i, ''),
        fileName: file.name,
        uploadedAt: new Date().toISOString(),
        serverFileUri: data.serverFileUri,
        chapters: rawChapters.map(
          (
            ch: {
              chapterNumber?: string;
              title?: string;
              subtopics?: string[];
              subjectDomain?: string;
            },
            idx: number
          ) => ({
            id: `${newDocId}-ch-${idx + 1}`,
            chapterNumber: String(ch.chapterNumber || String(idx + 1).padStart(2, '0')),
            title: String(ch.title || `Unit ${idx + 1}`),
            subtopics: Array.isArray(ch.subtopics) ? ch.subtopics.map(String) : [],
            subjectDomain: String(ch.subjectDomain || 'STEM'),
            completed: false,
          })
        ),
      };

      if (file.size <= 18 * 1024 * 1024) {
        const b64 = await fileToBase64(file);
        await savePdfBase64(newDocId, b64);
      }

      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDocId(newDoc.id);
      setActiveChapterId(newDoc.chapters[0].id);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not parse uploaded PDF.'
      );
    } finally {
      setIsUploadingPdf(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    const target = documents.find((d) => d.id === docId);
    if (!target || target.isDemo) return;
    await deleteDocumentAssets(
      docId,
      target.chapters.map((c) => c.id)
    );
    const remaining = documents.filter((d) => d.id !== docId);
    setDocuments(remaining);
    if (activeDocId === docId) {
      const nextDoc = remaining[0] ?? DEMO_STUDY_DOCUMENT;
      setActiveDocId(nextDoc.id);
      setActiveChapterId(nextDoc.chapters[0]?.id ?? DEMO_CHAPTER_ID);
    }
  };

  const liveTelemetry = useMemo(() => {
    if (!chapterPayload) return [];
    return computeLiveTelemetry(chapterPayload.sceneGraph, sliderValues);
  }, [chapterPayload, sliderValues]);

  const handleSendMessage = async (text: string) => {
    if (!activeDoc || !activeChapter || !chapterPayload) return;

    const userMsg: TutorMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setIsSendingChat(true);
    setChatError(null);
    await saveChapterMessages(activeDoc.id, activeChapter.id, nextHistory);

    try {
      const resp = await fetch('/api/tutor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentTitle: activeDoc.documentTitle,
          chapterTitle: activeChapter.title,
          summaryMarkdown: chapterPayload.summaryMarkdown,
          misconceptions: chapterPayload.misconceptions,
          sliderValues,
          liveTelemetry,
          messages: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Tutor request failed.');
      }

      const assistantMsg: TutorMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: data.reply || 'No response received.',
        timestamp: new Date().toISOString(),
      };

      const updated = [...nextHistory, assistantMsg];
      setMessages(updated);
      await saveChapterMessages(activeDoc.id, activeChapter.id, updated);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to reach AI Tutor.'
      );
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleClearMessages = async () => {
    if (!activeDoc || !activeChapter) return;
    setMessages([]);
    setChatError(null);
    await saveChapterMessages(activeDoc.id, activeChapter.id, []);
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#0d0e11] text-[#e5e7eb]">
      {/* Minimal Top Workspace Header */}
      <header className="h-[42px] shrink-0 bg-[#14161b] border-b border-[#1f232b] px-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setLeftOpen((o) => !o)}
            aria-label={leftOpen ? 'Collapse library sidebar' : 'Expand library sidebar'}
            aria-expanded={leftOpen}
            title="Toggle Library Sidebar ([)"
            className="p-1.5 rounded text-[#9ca3af] hover:text-[#e5e7eb] hover:bg-[#191c23] transition-colors shrink-0"
          >
            {leftOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <span className="text-sm font-semibold tracking-tight text-[#e5e7eb] font-display whitespace-nowrap shrink-0">
            Axiom
          </span>

          <span className="text-[#2e3440] hidden sm:inline" aria-hidden="true">
            /
          </span>

          <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#9ca3af] truncate min-w-0">
            <span className="truncate">{activeDoc?.documentTitle}</span>
            <span className="text-[#2e3440]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#e5e7eb] font-medium truncate">
              Ch. {activeChapter?.chapterNumber}: {activeChapter?.title}
            </span>
          </div>
        </div>

        {/* Layout Mode Segmented Control & Tutor Drawer Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Center workspace layout"
            className="flex items-center gap-0.5 p-0.5 bg-[#0d0e11] border border-[#1f232b] rounded"
          >
            <button
              type="button"
              onClick={() => setLayoutMode('split')}
              aria-pressed={layoutMode === 'split'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap ${
                layoutMode === 'split'
                  ? 'bg-[#191c23] text-[#e5e7eb]'
                  : 'text-[#9ca3af] hover:text-[#e5e7eb]'
              }`}
            >
              <Columns2 className="w-3 h-3" />
              <span>Split</span>
            </button>

            <button
              type="button"
              onClick={() => setLayoutMode('3d')}
              aria-pressed={layoutMode === '3d'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap ${
                layoutMode === '3d'
                  ? 'bg-[#191c23] text-[#60a5fa]'
                  : 'text-[#9ca3af] hover:text-[#e5e7eb]'
              }`}
            >
              <Box className="w-3 h-3" />
              <span>3D Focus</span>
            </button>

            <button
              type="button"
              onClick={() => setLayoutMode('notes')}
              aria-pressed={layoutMode === 'notes'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap ${
                layoutMode === 'notes'
                  ? 'bg-[#191c23] text-[#34d399]'
                  : 'text-[#9ca3af] hover:text-[#e5e7eb]'
              }`}
            >
              <FileText className="w-3 h-3" />
              <span>Notes Focus</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRightOpen((o) => !o)}
            aria-label={rightOpen ? 'Collapse AI tutor drawer' : 'Expand AI tutor drawer'}
            aria-expanded={rightOpen}
            title="Toggle Tutor Drawer (])"
            className="p-1.5 rounded text-[#9ca3af] hover:text-[#e5e7eb] hover:bg-[#191c23] transition-colors shrink-0"
          >
            {rightOpen ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main 3-Pane Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {leftOpen && (
          <LeftSidebar
            documents={documents}
            activeDocId={activeDocId}
            activeChapterId={activeChapterId}
            isUploading={isUploadingPdf}
            uploadError={uploadError}
            onSelectChapter={handleSelectChapter}
            onToggleChapterComplete={handleToggleChapterComplete}
            onUploadPdf={handleUploadPdf}
            onDeleteDocument={handleDeleteDocument}
          />
        )}

        {/* Center Main Workspace */}
        <main
          ref={centerContainerRef}
          className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[#0d0e11]"
        >
          {(layoutMode === 'split' || layoutMode === '3d') && (
            <div
              style={{
                height: layoutMode === 'split' ? `${splitRatio}%` : '100%',
              }}
              className="min-h-0 w-full overflow-hidden"
            >
              {chapterPayload ? (
                <SceneLab3D
                  sceneGraph={chapterPayload.sceneGraph}
                  sliderValues={sliderValues}
                  onSliderChange={(id, val) =>
                    setSliderValues((prev) => ({ ...prev, [id]: val }))
                  }
                  onResetAll={() =>
                    setSliderValues(getDefaultSliders(chapterPayload))
                  }
                />
              ) : (
                <div className="flex items-center justify-center h-full bg-[#0d0e11] text-xs text-[#9ca3af]">
                  {isLoadingChapter
                    ? 'Building 3D scene graph...'
                    : '3D visualizer awaits chapter study guide.'}
                </div>
              )}
            </div>
          )}

          {layoutMode === 'split' && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize 3D Lab and Study Notes split"
              tabIndex={0}
              onMouseDown={() => {
                isResizingRef.current = true;
                document.body.style.cursor = 'row-resize';
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  setSplitRatio((r) => Math.max(25, r - 4));
                } else if (e.key === 'ArrowDown') {
                  setSplitRatio((r) => Math.min(75, r + 4));
                }
              }}
              className="h-1.5 shrink-0 bg-[#14161b] border-y border-[#1f232b] hover:bg-[#60a5fa]/35 cursor-row-resize flex items-center justify-center transition-colors"
            >
              <span className="w-10 h-0.5 rounded bg-[#2e3440]" />
            </div>
          )}

          {(layoutMode === 'split' || layoutMode === 'notes') && (
            <div
              style={{
                height: layoutMode === 'split' ? `${100 - splitRatio}%` : '100%',
              }}
              className="min-h-0 w-full overflow-hidden"
            >
              <StudyNotesPane
                chapter={activeChapter}
                payload={chapterPayload}
                isLoading={isLoadingChapter}
                error={chapterError}
                isDemoChapter={
                  activeDoc?.id === DEMO_DOCUMENT_ID &&
                  activeChapter?.id === DEMO_CHAPTER_ID
                }
                onRegenerate={() => {
                  if (activeDoc && activeChapter) {
                    fetchAndCacheChapter(activeDoc, activeChapter, true);
                  }
                }}
              />
            </div>
          )}
        </main>

        {rightOpen && (
          <TutorDrawer
            chapterTitle={activeChapter?.title ?? ''}
            parameters={chapterPayload?.sceneGraph.parameters ?? []}
            sliderValues={sliderValues}
            liveTelemetry={liveTelemetry}
            messages={messages}
            isSending={isSendingChat}
            error={chatError}
            onSendMessage={handleSendMessage}
            onClearMessages={handleClearMessages}
          />
        )}
      </div>
    </div>
  );
}
