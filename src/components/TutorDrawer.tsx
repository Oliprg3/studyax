import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquare, Send, Trash2 } from 'lucide-react';
import type { SceneParameter, TutorMessage } from '../types/study';
import type { EvaluatedTelemetryItem } from '../utils/mathEvaluator';
import { MarkdownMath } from './MarkdownMath';

interface TutorDrawerProps {
  chapterTitle: string;
  parameters: SceneParameter[];
  sliderValues: Record<string, number>;
  liveTelemetry: EvaluatedTelemetryItem[];
  messages: TutorMessage[];
  isSending: boolean;
  error: string | null;
  onSendMessage: (text: string) => void;
  onClearMessages: () => void;
}

const QUICK_PROMPTS = [
  'Explain my current 3D slider state',
  'Give me a fast exam trap question',
  'How do I avoid unit mistakes here?',
];

export const TutorDrawer: React.FC<TutorDrawerProps> = ({
  chapterTitle,
  parameters,
  sliderValues,
  liveTelemetry,
  messages,
  isSending,
  error,
  onSendMessage,
  onClearMessages,
}) => {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    setDraft('');
    onSendMessage(trimmed);
  };

  return (
    <aside
      aria-label="Context-aware exam tutor"
      className="w-[320px] shrink-0 h-full bg-[#14161b] border-l border-[#1f232b] flex flex-col overflow-hidden"
    >
      {/* Tutor Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#1f232b] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
          <h2 className="text-xs font-semibold text-[#e5e7eb] truncate font-display">
            Context Tutor
          </h2>
        </div>

        <button
          type="button"
          onClick={onClearMessages}
          aria-label="Clear tutor chat"
          title="Clear conversation"
          className="p-1 text-[#6b7280] hover:text-[#e5e7eb] transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live Synced 3D State Context Strip */}
      <div className="px-3.5 py-2 bg-[#0d0e11] border-b border-[#1f232b] shrink-0">
        <div className="text-[11px] font-medium text-[#9ca3af] truncate">
          {chapterTitle}
        </div>
        {parameters.length > 0 && (
          <div className="mt-1 text-[11px] font-mono text-[#60a5fa] tabular-nums flex flex-wrap gap-x-2 gap-y-0.5">
            {parameters.map((p, idx) => (
              <span key={p.id}>
                {idx > 0 && (
                  <span className="text-[#2e3440] mr-2" aria-hidden="true">
                    ·
                  </span>
                )}
                {p.label}: {sliderValues[p.id] ?? p.defaultValue}
                {p.unit ? ` ${p.unit}` : ''}
              </span>
            ))}
          </div>
        )}
        {liveTelemetry.length > 0 && (
          <div className="mt-1 text-[10px] font-mono text-[#9ca3af] tabular-nums truncate">
            {liveTelemetry[0].label}: {liveTelemetry[0].value}
            {liveTelemetry[0].unit ? ` ${liveTelemetry[0].unit}` : ''}
          </div>
        )}
      </div>

      {/* Chat Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {messages.length === 0 && (
          <div className="text-xs text-[#9ca3af] leading-relaxed py-2">
            Ask any exam question about this chapter. Your current 3D slider values and live formula outputs are automatically included.
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-md p-3 text-xs border ${
              msg.role === 'user'
                ? 'bg-[#60a5fa]/10 border-[#60a5fa]/30 text-[#e5e7eb] ml-4'
                : 'bg-[#0d0e11] border-[#1f232b] text-[#e5e7eb] mr-2'
            }`}
          >
            <div className="text-[10px] font-medium text-[#6b7280] mb-1">
              {msg.role === 'user' ? 'You' : 'Axiom Tutor'}
            </div>
            <MarkdownMath content={msg.content} />
          </div>
        ))}

        {isSending && (
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-[#0d0e11] border border-[#1f232b] text-xs text-[#9ca3af]">
            <Loader2 className="w-3.5 h-3.5 text-[#60a5fa] animate-spin" />
            <span>Analyzing chapter & 3D state...</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="px-3 py-2 rounded bg-[#f87171]/10 border border-[#f87171]/30 text-[11px] text-[#f87171]"
          >
            {error}
          </div>
        )}
      </div>

      {/* Quick Prompts & Composer */}
      <div className="p-3 border-t border-[#1f232b] bg-[#14161b] space-y-2 shrink-0">
        <div className="flex flex-wrap gap-1">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isSending}
              onClick={() => onSendMessage(prompt)}
              className="text-[10.5px] px-2 py-1 rounded border border-[#1f232b] bg-[#0d0e11] text-[#9ca3af] hover:text-[#e5e7eb] hover:border-[#2e3440] transition-colors text-left"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-end gap-1.5">
          <label htmlFor="tutor-chat-input" className="sr-only">
            Ask a question about this chapter
          </label>
          <textarea
            id="tutor-chat-input"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            placeholder="Ask about a trap, formula, or 3D state..."
            className="flex-1 resize-none rounded bg-[#0d0e11] border border-[#1f232b] px-2.5 py-2 text-xs text-[#e5e7eb] placeholder:text-[#6b7280] focus:outline-none focus:border-[#60a5fa]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isSending}
            aria-label="Send message to tutor"
            className="h-[34px] px-2.5 rounded bg-[#60a5fa] text-[#0d0e11] font-medium hover:bg-[#93c5fd] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 flex items-center justify-center"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </aside>
  );
};
