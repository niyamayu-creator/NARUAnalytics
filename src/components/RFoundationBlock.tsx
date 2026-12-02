import React, { useState } from 'react';
import { Code2, ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';

interface RFoundationBlockProps {
  title: string;
  rFunctions: string;
  code: string;
  originNote: string;
  defaultOpen?: boolean;
}

export const RFoundationBlock: React.FC<RFoundationBlockProps> = ({
  title,
  rFunctions,
  code,
  originNote,
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-4 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Code2 className="w-4 h-4 text-[#0F2C59] shrink-0" />
          <div className="min-w-0">
            <span className="text-sm font-semibold text-slate-900">
              Fundamento estadístico en R: {title}
            </span>
            <span className="ml-2 text-xs font-mono text-slate-500">
              {rFunctions}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline text-xs text-slate-500">{originNote}</span>
          {open ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </div>
      </button>

      {open && (
        <div className="border-t border-slate-200 bg-slate-950 text-slate-100 p-4">
          <div className="flex items-center justify-between gap-4 mb-3">
            <p className="text-xs text-slate-300">{originNote}</p>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar código R'}
            </button>
          </div>
          <pre className="text-xs font-mono leading-relaxed overflow-x-auto text-slate-100">
            <code>{code}</code>
          </pre>
        </div>
      )}
    </div>
  );
};
