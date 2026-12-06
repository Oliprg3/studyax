import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Lightbulb,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type { ChapterNode, ChapterStudyPayload } from '../types/study';
import { MarkdownMath } from './MarkdownMath';

interface StudyNotesPaneProps {
  chapter: ChapterNode;
  payload: ChapterStudyPayload | null;
  isLoading: boolean;
  error: string | null;
  isDemoChapter: boolean;
  onRegenerate: () => void;
}

type NotesSectionFilter = 'all' | 'concept' | 'traps' | 'playbook';

export const StudyNotesPane: React.FC<StudyNotesPaneProps> = ({
  chapter,
  payload,
  isLoading,
  error,
  isDemoChapter,
  onRegenerate,
}) => {
  const [sectionFilter, setSectionFilter] = useState<NotesSectionFilter>('all');

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#0d0e11] p-6 text-center">
        <Loader2 className="w-5 h-5 text-[#60a5fa] animate-spin mb-2.5" />
        <p className="text-sm font-medium text-[#e5e7eb]">
          Synthesizing 3D visual lab & exam study guide
        </p>
        <p className="text-xs text-[#9ca3af] mt-1">
          Chapter {chapter.chapterNumber} · {chapter.title}
        </p>
      </div>
    );
  }

  if (error && !payload) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#0d0e11] p-6 text-center">
        <div className="max-w-md bg-[#14161b] border border-[#f87171]/35 rounded-md p-4">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#f87171] mb-1.5">
            <AlertTriangle className="w-4 h-4" />
            <span>Failed to Generate Study Guide</span>
          </div>
          <p className="text-xs text-[#d1d5db] mb-3">{error}</p>
          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#60a5fa]/15 text-[#60a5fa] border border-[#60a5fa]/40 hover:bg-[#60a5fa]/25 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Generation</span>
          </button>
        </div>
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="flex items-center justify-center h-full bg-[#0d0e11] text-xs text-[#9ca3af]">
        Select a chapter from the sidebar to open its study guide.
      </div>
    );
  }

  const showConcept = sectionFilter === 'all' || sectionFilter === 'concept';
  const showTraps = sectionFilter === 'all' || sectionFilter === 'traps';
  const showPlaybook = sectionFilter === 'all' || sectionFilter === 'playbook';

  return (
    <div className="flex flex-col h-full bg-[#0d0e11] overflow-hidden">
      {/* Notes Sub-Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 bg-[#14161b] border-b border-[#1f232b] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs text-[#60a5fa]">
            Ch. {chapter.chapterNumber}
          </span>
          <span className="text-[#2e3440]" aria-hidden="true">
            ·
          </span>
          <h2 className="text-xs font-semibold text-[#e5e7eb] truncate font-display">
            {chapter.title}
          </h2>
          <span className="text-[#2e3440] hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-[11px] text-[#9ca3af] hidden sm:inline">
            {chapter.subjectDomain}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Study note sections"
            className="flex items-center gap-0.5 p-0.5 bg-[#0d0e11] border border-[#1f232b] rounded"
          >
            {(
              [
                ['all', 'All'],
                ['concept', 'Concept'],
                ['traps', 'Traps'],
                ['playbook', 'Playbook'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={sectionFilter === key}
                onClick={() => setSectionFilter(key)}
                className={`px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap ${
                  sectionFilter === key
                    ? 'bg-[#191c23] text-[#e5e7eb]'
                    : 'text-[#9ca3af] hover:text-[#e5e7eb]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!isDemoChapter && (
            <button
              type="button"
              onClick={onRegenerate}
              title="Regenerate notes & 3D scene"
              aria-label="Regenerate chapter notes"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#1f232b] bg-[#0d0e11] text-[#9ca3af] hover:text-[#e5e7eb] hover:border-[#2e3440] transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Regenerate</span>
            </button>
          )}
        </div>
      </div>

      {/* Notes Content Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
        {error && (
          <div className="px-3 py-2 rounded bg-[#f87171]/10 border border-[#f87171]/30 text-xs text-[#f87171]">
            {error}
          </div>
        )}

        {/* Section A: Core Concept Breakdown */}
        {showConcept && (
          <section aria-labelledby="section-core-concept">
            <div className="flex items-center gap-2 pb-2 mb-3 border-b border-[#1f232b]">
              <BookOpen className="w-3.5 h-3.5 text-[#60a5fa]" />
              <h3
                id="section-core-concept"
                className="text-xs font-semibold tracking-wide text-[#e5e7eb] font-display"
              >
                01. Core Concept Breakdown
              </h3>
            </div>
            <div className="bg-[#14161b] border border-[#1f232b] rounded-md p-4">
              <MarkdownMath content={payload.summaryMarkdown} />
            </div>
          </section>
        )}

        {/* Section B: Common Misconceptions (Exam Trap vs Reality & Why) */}
        {showTraps && (
          <section aria-labelledby="section-misconceptions">
            <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#1f232b]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-[#f87171]" />
                <h3
                  id="section-misconceptions"
                  className="text-xs font-semibold tracking-wide text-[#e5e7eb] font-display"
                >
                  02. Common Misconceptions
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#6b7280] tabular-nums">
                {payload.misconceptions.length} traps
              </span>
            </div>

            <div className="space-y-3">
              {payload.misconceptions.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#14161b] border border-[#1f232b] rounded-md overflow-hidden"
                >
                  <div className="px-3.5 py-2 border-b border-[#1f232b] text-xs font-semibold text-[#e5e7eb]">
                    {item.title}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#1f232b]">
                    <div className="p-3.5 bg-[#f87171]/[0.03]">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#f87171] mb-1.5">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Exam Trap</span>
                      </div>
                      <MarkdownMath content={item.examTrap} />
                    </div>
                    <div className="p-3.5 bg-[#34d399]/[0.03]">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#34d399] mb-1.5">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Reality & Why</span>
                      </div>
                      <MarkdownMath content={item.realityAndWhy} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Section C: Exam Tips, Shortcuts & Formula Playbook */}
        {showPlaybook && (
          <section aria-labelledby="section-playbook">
            <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#1f232b]">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-3.5 h-3.5 text-[#34d399]" />
                <h3
                  id="section-playbook"
                  className="text-xs font-semibold tracking-wide text-[#e5e7eb] font-display"
                >
                  03. Exam Tips, Shortcuts & Formula Playbook
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#6b7280] tabular-nums">
                {payload.examTricks.length} rules
              </span>
            </div>

            <div className="space-y-3">
              {payload.examTricks.map((trick) => (
                <div
                  key={trick.id}
                  className="bg-[#14161b] border border-[#1f232b] rounded-md p-3.5 space-y-2.5"
                >
                  <div className="text-xs font-semibold text-[#e5e7eb]">
                    {trick.title}
                  </div>

                  {trick.formulaLatex && (
                    <MarkdownMath content={`$$${trick.formulaLatex}$$`} />
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-[11px] font-medium text-[#60a5fa] mb-1">
                        Exact Condition
                      </div>
                      <MarkdownMath content={trick.condition} />
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-[#34d399] mb-1">
                        Fast Shortcut
                      </div>
                      <MarkdownMath content={trick.shortcut} />
                    </div>
                  </div>

                  {trick.unitTrap && (
                    <div className="pt-2 border-t border-[#1f232b] text-xs flex items-baseline gap-1.5">
                      <span className="font-semibold text-[#f87171] shrink-0">
                        Unit Trap:
                      </span>
                      <MarkdownMath content={trick.unitTrap} className="inline" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
