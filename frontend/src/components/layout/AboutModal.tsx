import { useEffect } from 'react';
import { FileOutput, Minimize2, PenLine, X } from 'lucide-react';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AboutModal({ isOpen, onClose }: AboutModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-app-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        {/* Soft blue header */}
        <div className="flex items-start justify-between border-b border-sky-200 bg-sky-50 px-6 py-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/pdf-solution-logo-P-transparent.png"
              alt="PDF Editor & Converter"
              className="h-14 w-14 rounded-xl bg-white p-1 shadow-sm ring-1 ring-sky-200 object-contain"
            />
            <div>
              <h2
                id="about-app-title"
                className="text-lg font-bold text-slate-900"
              >
                PDF Editor &amp; Converter
              </h2>
              <p className="text-xs font-medium text-sky-700">
                Edit, Compress &amp; Convert PDF Files
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-sky-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Description body */}
        <div className="space-y-4 px-6 py-5 text-sm text-slate-600">
          <p className="leading-relaxed">
            A lightweight, all-in-one web application for editing, compressing,
            and converting PDF documents quickly and cleanly.
          </p>

          <ul className="space-y-2.5 text-xs">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <PenLine className="h-3.5 w-3.5" />
              </span>
              <span>
                <strong className="text-slate-800">Edit &amp; Annotate:</strong>{' '}
                edit existing text cleanly without covering stamps or signatures,
                add text, draw, highlight, insert shapes &amp; images, redact,
                watermark, and crop pages.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                <Minimize2 className="h-3.5 w-3.5" />
              </span>
              <span>
                <strong className="text-slate-800">Compress PDF:</strong>{' '}
                reduce file size with Low, Medium, or High compression presets.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <FileOutput className="h-3.5 w-3.5" />
              </span>
              <span>
                <strong className="text-slate-800">Convert PDF:</strong> export
                documents to JPG images, Word (<code>.docx</code>), or Excel (
                <code>.xlsx</code>).
              </span>
            </li>
          </ul>
        </div>

        {/* Credit footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-3.5">
          <p className="text-xs font-medium text-slate-500">
            Created by Awan Hitam Project (2026)
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#0b66ff] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0954d6]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
