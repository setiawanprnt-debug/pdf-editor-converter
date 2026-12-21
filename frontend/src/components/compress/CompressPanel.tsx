import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FolderOpen,
  Loader2,
  Minimize2,
} from 'lucide-react';
import {
  CompressionLevel,
  ConversionResult,
  PdfFileRecord,
} from '../../types/pdf';
import { compressPdfFile } from '../../utils/api';
import { formatBytes, triggerBlobDownload } from '../../utils/format';

interface CompressPanelProps {
  pdfFile: PdfFileRecord;
  onReplacePdf: () => void;
}

const LEVELS: Array<{
  id: CompressionLevel;
  title: string;
  badge: string;
  desc: string;
}> = [
  {
    id: 'low',
    title: 'Low Compression',
    badge: 'High Quality',
    desc: 'Lossless structural optimization. Preserves full image resolution.',
  },
  {
    id: 'medium',
    title: 'Medium Compression',
    badge: 'Recommended',
    desc: 'Balanced size reduction with crisp readability (150 DPI image optimization).',
  },
  {
    id: 'high',
    title: 'High Compression',
    badge: 'Smallest Size',
    desc: 'Maximum file size reduction for email or web upload.',
  },
];

export function CompressPanel({ pdfFile, onReplacePdf }: CompressPanelProps) {
  const [level, setLevel] = useState<CompressionLevel>('medium');
  const [isCompressing, setIsCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [pdfFile]);

  const handleCompress = async () => {
    setIsCompressing(true);
    setError(null);
    setResult(null);
    try {
      const res = await compressPdfFile(pdfFile.bytes, pdfFile.name, level);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Compression failed.');
    } finally {
      setIsCompressing(false);
    }
  };

  const reductionPct = Number(result?.summary.reduction_percent ?? 0);

  return (
    <div className="flex flex-1 flex-col overflow-auto bg-[#eef2f6]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/80 bg-[#dbeafe] px-6 py-3">
        <div className="flex items-center gap-3">
          <h1 className="text-base font-bold text-slate-900">Compress PDF</h1>
          <span className="rounded-lg bg-white/80 px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-sky-200/80">
            {pdfFile.name} · {pdfFile.pageCount} page{pdfFile.pageCount === 1 ? '' : 's'} ·{' '}
            {formatBytes(pdfFile.size)}
          </span>
        </div>

        <button
          type="button"
          onClick={onReplacePdf}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white/85 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-white"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Upload Different PDF
        </button>
      </header>

      <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
        <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/80">
          <h2 className="text-sm font-semibold text-slate-800">
            Select Compression Level
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {LEVELS.map((opt) => {
              const selected = level === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLevel(opt.id)}
                  className={`flex flex-col items-start rounded-xl border p-4 text-left transition ${
                    selected
                      ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      opt.id === 'medium'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {opt.badge}
                  </span>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">{opt.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex items-center justify-end border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={isCompressing}
              onClick={handleCompress}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0b66ff] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0954d6] disabled:opacity-60"
            >
              {isCompressing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Compressing...
                </>
              ) : (
                <>
                  <Minimize2 className="h-4 w-4" />
                  Compress PDF
                </>
              )}
            </button>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {result && (
          <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Compression Complete
                  </h3>
                  <p className="text-xs text-slate-500">
                    {formatBytes(pdfFile.size)} → {formatBytes(result.blob.size)}{' '}
                    {reductionPct > 0 ? (
                      <span className="font-semibold text-emerald-600">
                        ({reductionPct}% smaller)
                      </span>
                    ) : (
                      <span className="text-slate-500">(already optimized)</span>
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => triggerBlobDownload(result.blob, result.filename)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <Download className="h-4 w-4" />
                Download Compressed PDF
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
