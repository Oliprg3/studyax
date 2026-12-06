import React, { useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { StudyDocument } from '../types/study';

interface LeftSidebarProps {
  documents: StudyDocument[];
  activeDocId: string;
  activeChapterId: string;
  isUploading: boolean;
  uploadError: string | null;
  onSelectChapter: (docId: string, chapterId: string) => void;
  onToggleChapterComplete: (docId: string, chapterId: string) => void;
  onUploadPdf: (file: File) => void;
  onDeleteDocument: (docId: string) => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  documents,
  activeDocId,
  activeChapterId,
  isUploading,
  uploadError,
  onSelectChapter,
  onToggleChapterComplete,
  onUploadPdf,
  onDeleteDocument,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [expandedDocs, setExpandedDocs] = useState<Record<string, boolean>>({});

  const handleFileList = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    onUploadPdf(file);
  };

  const toggleDocExpanded = (docId: string) => {
    setExpandedDocs((prev) => ({
      ...prev,
      [docId]: !(prev[docId] ?? true),
    }));
  };

  return (
    <aside
      aria-label="Library and chapter navigation"
      className="w-[240px] shrink-0 h-full bg-[#14161b] border-r border-[#1f232b] flex flex-col overflow-hidden"
    >
      {/* PDF Upload Dropzone */}
      <div className="p-3 border-b border-[#1f232b]">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            handleFileList(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFileList(e.dataTransfer.files);
          }}
          className={`w-full flex flex-col items-center justify-center gap-1.5 px-3 py-3 rounded border border-dashed text-center transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
            isDragging
              ? 'border-[#60a5fa] bg-[#60a5fa]/10 text-[#e5e7eb]'
              : 'border-[#2a303c] bg-[#0d0e11] text-[#9ca3af] hover:border-[#60a5fa]/60 hover:text-[#e5e7eb]'
          }`}
        >
          {isUploading ? (
            <>
              <Loader2 className="w-4 h-4 text-[#60a5fa] animate-spin" />
              <span className="text-xs font-medium text-[#e5e7eb]">
                Parsing PDF chapters...
              </span>
            </>
          ) : (
            <>
              <Upload className="w-4 h-4 text-[#60a5fa]" />
              <span className="text-xs font-medium text-[#e5e7eb]">
                Upload Textbook PDF
              </span>
              <span className="text-[11px] text-[#6b7280]">
                Drop file or browse (max 25 MB)
              </span>
            </>
          )}
        </button>

        {uploadError && (
          <div
            role="alert"
            className="mt-2 px-2.5 py-2 rounded bg-[#f87171]/10 border border-[#f87171]/30 text-[11px] text-[#f87171] leading-snug"
          >
            {uploadError}
          </div>
        )}
      </div>

      {/* Saved PDF Library & Extracted Chapter Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-3">
        <div className="px-1.5 flex items-center justify-between text-[11px] font-medium text-[#6b7280]">
          <span>Library & Chapters</span>
          <span className="font-mono tabular-nums">{documents.length}</span>
        </div>

        {documents.map((doc) => {
          const isExpanded = expandedDocs[doc.id] ?? true;
          const completedCount = doc.chapters.filter((c) => c.completed).length;

          return (
            <div key={doc.id} className="space-y-1">
              <div className="group flex items-center gap-1 px-1.5 py-1 rounded hover:bg-[#191c23]">
                <button
                  type="button"
                  onClick={() => toggleDocExpanded(doc.id)}
                  aria-expanded={isExpanded}
                  aria-label={`Toggle ${doc.documentTitle}`}
                  className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                  )}
                  <FileText className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
                  <span className="text-xs font-medium text-[#e5e7eb] truncate">
                    {doc.documentTitle}
                  </span>
                </button>

                <span className="text-[10px] font-mono text-[#6b7280] tabular-nums shrink-0">
                  {completedCount}/{doc.chapters.length}
                </span>

                {!doc.isDemo && (
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.id)}
                    aria-label={`Delete ${doc.documentTitle}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6b7280] hover:text-[#f87171] transition-opacity"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>

              {isExpanded && (
                <div className="pl-3 space-y-0.5 border-l border-[#1f232b] ml-3">
                  {doc.chapters.map((chapter) => {
                    const isActive =
                      doc.id === activeDocId && chapter.id === activeChapterId;

                    return (
                      <div
                        key={chapter.id}
                        className={`flex items-start gap-1.5 px-2 py-1.5 rounded text-xs transition-colors ${
                          isActive
                            ? 'bg-[#60a5fa]/12 text-[#e5e7eb] border border-[#60a5fa]/35'
                            : 'text-[#9ca3af] hover:bg-[#191c23] hover:text-[#e5e7eb] border border-transparent'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleChapterComplete(doc.id, chapter.id)}
                          aria-label={
                            chapter.completed
                              ? `Mark ${chapter.title} incomplete`
                              : `Mark ${chapter.title} complete`
                          }
                          className="mt-0.5 shrink-0 text-[#6b7280] hover:text-[#34d399] transition-colors"
                        >
                          {chapter.completed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#34d399]" />
                          ) : (
                            <Circle className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectChapter(doc.id, chapter.id)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-mono text-[10px] text-[#6b7280] shrink-0">
                              {chapter.chapterNumber}
                            </span>
                            <span className="font-medium leading-snug line-clamp-2">
                              {chapter.title}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#6b7280] mt-0.5 truncate">
                            {chapter.subjectDomain} · {chapter.subtopics.length} topics
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Keyboard Shortcut Hint */}
      <div className="px-3 py-2 border-t border-[#1f232b] text-[11px] text-[#6b7280] flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <BookOpen className="w-3 h-3" />
          <span>Local Cache Active</span>
        </span>
        <span className="font-mono text-[10px]">[ toggle</span>
      </div>
    </aside>
  );
};
