import React from 'react';
import { cn } from '@/lib/utils';

interface MarkdownViewProps {
  content: string;
  className?: string;
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-emerald-300 font-mono"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-300">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownView({ content, className }: MarkdownViewProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    nodes.push(
      <ul key={`ul_${keyPrefix}`} className="my-2 space-y-1.5 pl-4 text-sm text-slate-200 list-disc">
        {listItems.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {renderInline(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(String(idx));
      return;
    }
    if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
      return;
    }
    if (/^\d+\.\s+/.test(line)) {
      flushList(String(idx));
      nodes.push(
        <p key={idx} className="my-1.5 text-sm leading-relaxed text-slate-200">
          {renderInline(line)}
        </p>
      );
      return;
    }
    flushList(String(idx));
    if (line.startsWith('#### ')) {
      nodes.push(
        <h4 key={idx} className="mt-3 mb-1 text-sm font-semibold text-emerald-300">
          {renderInline(line.slice(5))}
        </h4>
      );
    } else if (line.startsWith('### ')) {
      nodes.push(
        <h3 key={idx} className="mt-3 mb-1.5 text-base font-semibold text-slate-50">
          {renderInline(line.slice(4))}
        </h3>
      );
    } else if (line.startsWith('## ')) {
      nodes.push(
        <h2 key={idx} className="mt-3 mb-1.5 text-base font-bold text-slate-50">
          {renderInline(line.slice(3))}
        </h2>
      );
    } else if (line.startsWith('> ')) {
      nodes.push(
        <blockquote
          key={idx}
          className="my-2 rounded-xl border-l-2 border-indigo-400/70 bg-indigo-950/35 px-3 py-2 text-xs leading-relaxed text-indigo-200"
        >
          {renderInline(line.slice(2))}
        </blockquote>
      );
    } else {
      nodes.push(
        <p key={idx} className="my-1.5 text-sm leading-relaxed text-slate-200">
          {renderInline(line)}
        </p>
      );
    }
  });
  flushList('end');

  return <div className={cn('space-y-0.5', className)}>{nodes}</div>;
}
