import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  ConversionResult,
  ConvertTarget,
  ExcelMode,
  PdfFileRecord,
} from '../../types/pdf';
import {
  convertPdfToExcel,
  convertPdfToJpg,
  convertPdfToWord,
} from '../../utils/api';
import { formatBytes, triggerBlobDownload } from '../../utils/format';

interface ConverterPanelProps {
  pdfFile: PdfFileRecord;
  onReplacePdf: () => void;
}

const TARGET_CARDS: Array<{
  id: ConvertTarget;
  title: string;
  ext: string;
  desc: string;
  icon: typeof ImageIcon;
  badgeColor: string;
}> = [
  {
    id: 'jpg',
    title: 'PDF to JPG',
    ext: '.jpg / .zip',
    desc: 'Export each PDF page as a sharp JPEG image.',
    icon: ImageIcon,
    badgeColor: 'bg-amber-50 text-amber-600 border-amber-200',
  },
  {
    id: 'word',
    title: 'PDF to Word',
    ext: '.docx',
    desc: 'Convert PDF layouts, text, and tables into an editable Word file.',
    icon: FileText,
    badgeColor: 'bg-blue-50 text-blue-600 border-blue-200',
  },
  {
    id: 'excel',
    title: 'PDF to Excel',
    ext: '.xlsx',
    desc: 'Extract tables and structured rows into clean Excel spreadsheets.',
    icon: FileSpreadsheet,
    badgeColor: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  },
];

export function ConverterPanel({ pdfFile, onReplacePdf }: ConverterPanelProps) {
  const [target, setTarget] = useState<ConvertTarget>('jpg');
  const [dpi, setDpi] = useState<number>(150);
  const [excelMode, setExcelMode] = useState<ExcelMode>('per_page');
  const [pageScope, setPageScope] = useState<'all' | 'custom'>('all');
  const [customRange, setCustomRange] = useState<string>('1-3');

  const [isConverting, setIsConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);

  // Clean up object URLs on new result or unmount
  useEffect(() => {
    return () => {
      result?.jpgPreviews?.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [result]);

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [pdfFile, target]);

  const handleConvert = async () => {
    setIsConverting(true);
    setError(null);
    setResult(null);
    const pageRange = pageScope === 'all' ? 'all' : customRange.trim() || 'all';

    try {
      let res: ConversionResult;
      if (target === 'jpg') {
        res = await convertPdfToJpg(pdfFile.bytes, pdfFile.name, {
          dpi,
          quality: 88,
          pageRange,
        });
      } else if (target === 'word') {
        res = await convertPdfToWord(pdfFile.bytes, pdfFile.name, { pageRange });
      } else {
        res = await convertPdfToExcel(pdfFile.bytes, pdfFile.name, {
          mode: excelMode,
          pageRange,
        });
      }
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-auto bg-[#eef2f6]">
      {/* Top Bar — Soft Blue */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/80 bg-[#dbeafe] px-6 py-3">
        <div className="flex items-center gap-3">
          <h1 className="text-base font-bold text-slate-900">PDF Converter</h1>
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

      <div className="mx-auto w-full max-w-4xl space-y-6 p-6">
        {/* Step 1: Select Output Format */}
        <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/80">
          <h2 className="text-sm font-semibold text-slate-800">
            1. Choose Target Format
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {TARGET_CARDS.map((card) => {
              const Icon = card.icon;
              const selected = target === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setTarget(card.id)}
                  className={`flex flex-col items-start rounded-xl border p-4 text-left transition ${
                    selected
                      ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${card.badgeColor}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {card.ext}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">{card.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {card.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 2: Conversion Options */}
        <section className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-200/80">
          <h2 className="text-sm font-semibold text-slate-800">
            2. Conversion Options
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {/* Page Range */}
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Pages to Convert
              </label>
              <div className="mt-2 flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                  <input
                    type="radio"
                    name="pageScope"
                    checked={pageScope === 'all'}
                    onChange={() => setPageScope('all')}
                  />
                  All ({pdfFile.pageCount})
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                  <input
                    type="radio"
                    name="pageScope"
                    checked={pageScope === 'custom'}
                    onChange={() => setPageScope('custom')}
                  />
                  Custom range
                </label>
                {pageScope === 'custom' && (
                  <input
                    type="text"
                    value={customRange}
                    onChange={(e) => setCustomRange(e.target.value)}
                    placeholder="e.g. 1-3, 5"
                    className="w-28 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                  />
                )}
              </div>
            </div>

            {/* Target-Specific Options */}
            {target === 'jpg' && (
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Image Resolution (DPI)
                </label>
                <div className="mt-2 flex gap-2">
                  {[
                    { value: 120, label: 'Web (120 DPI)' },
                    { value: 150, label: 'Standard (150 DPI)' },
                    { value: 300, label: 'High (300 DPI)' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDpi(opt.value)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        dpi === opt.value
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {target === 'excel' && (
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Worksheet Layout
                </label>
                <select
                  value={excelMode}
                  onChange={(e) => setExcelMode(e.target.value as ExcelMode)}
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
                >
                  <option value="per_page">One sheet per page (Recommended)</option>
                  <option value="single_sheet">Combine all data into one sheet</option>
                  <option value="tables_only">One sheet per detected table</option>
                </select>
              </div>
            )}

            {target === 'word' && (
              <div className="flex items-center text-xs text-slate-500">
                Preserves text formatting, headings, tables, and embedded images into a `.docx` file.
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={isConverting}
              onClick={handleConvert}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0b66ff] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0954d6] disabled:opacity-60"
            >
              {isConverting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Converting...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Convert to {target.toUpperCase()}
                </>
              )}
            </button>
          </div>
        </section>

        {/* Error Banner */}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Step 3: Result & Download */}
        {result && (
          <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Conversion Complete!
                  </h3>
                  <p className="text-xs text-slate-500">
                    {result.filename} · {formatBytes(result.blob.size)}
                    {typeof result.summary.pages_converted === 'number' &&
                      ` · ${result.summary.pages_converted} page(s)`}
                    {typeof result.summary.tables_found === 'number' &&
                      ` · ${result.summary.tables_found} table(s) detected`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => triggerBlobDownload(result.blob, result.filename)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <Download className="h-4 w-4" />
                Download {result.filename.endsWith('.zip') ? 'All (.zip)' : 'File'}
              </button>
            </div>

            {/* Individual JPG Previews */}
            {result.jpgPreviews && result.jpgPreviews.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-5">
                <p className="mb-3 text-xs font-semibold text-slate-600">
                  Converted Image Preview ({result.jpgPreviews.length})
                </p>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {result.jpgPreviews.map((img) => (
                    <div
                      key={img.name}
                      className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                    >
                      <div className="aspect-[3/4] overflow-hidden bg-white p-1.5">
                        <img
                          src={img.url}
                          alt={img.name}
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-2.5 py-2">
                        <span className="truncate text-[11px] font-medium text-slate-700">
                          {img.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => triggerBlobDownload(img.blob, img.name)}
                          title={`Download ${img.name}`}
                          className="shrink-0 rounded-md bg-white p-1 text-blue-600 ring-1 ring-slate-200 hover:bg-blue-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
