import React from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';

interface MarkdownMathProps {
  content: string;
  className?: string;
}

export const MarkdownMath: React.FC<MarkdownMathProps> = ({
  content,
  className = '',
}) => {
  return (
    <div className={`axiom-markdown text-sm leading-relaxed text-[#e5e7eb] ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          h1: ({ children }) => (
            <h3 className="text-base font-semibold text-[#e5e7eb] mt-4 mb-2 font-display">
              {children}
            </h3>
          ),
          h2: ({ children }) => (
            <h3 className="text-sm font-semibold text-[#e5e7eb] mt-4 mb-2 font-display">
              {children}
            </h3>
          ),
          h3: ({ children }) => (
            <h4 className="text-sm font-semibold text-[#e5e7eb] mt-3.5 mb-1.5 font-display">
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className="text-[13.5px] leading-[1.65] text-[#d1d5db] mb-2.5 last:mb-0">
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5 text-[13.5px] text-[#d1d5db] mb-3">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5 text-[13.5px] text-[#d1d5db] mb-3">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-[1.6]">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[#f3f4f6]">{children}</strong>
          ),
          code: ({ children, className: codeClass }) => {
            const isBlock = Boolean(codeClass && codeClass.includes('language-'));
            if (isBlock) {
              return (
                <code className="block bg-[#0d0e11] border border-[#1f232b] rounded p-2.5 text-xs font-mono text-[#e5e7eb] overflow-x-auto my-2">
                  {children}
                </code>
              );
            }
            return (
              <code className="bg-[#191c23] border border-[#1f232b] px-1.5 py-0.5 rounded text-xs font-mono text-[#60a5fa]">
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
