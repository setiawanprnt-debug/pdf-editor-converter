import React, { useRef, useState } from 'react';
import { FileUp, ShieldCheck } from 'lucide-react';

interface DropzoneProps {
  title: string;
  subtitle: string;
  accentLabel?: string;
  maxSizeLabel?: string;
  isLoading?: boolean;
  onFileSelected: (file: File) => void;
}

export function Dropzone({
  title,
  subtitle,
  accentLabel = 'Choose PDF File',
  maxSizeLabel = '1 MB',
  isLoading = false,
  onFileSelected,
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      onFileSelected(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`w-full max-w-xl rounded-2xl border-2 border-dashed bg-white p-10 text-center shadow-sm transition ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70 scale-[1.01]'
            : 'border-slate-300 hover:border-blue-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          <FileUp className="h-8 w-8" />
        </div>

        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">{subtitle}</p>

        <div className="mt-7 flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0b66ff] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0954d6] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <FileUp className="h-4 w-4" />
            {isLoading ? 'Loading PDF...' : accentLabel}
          </button>
          <span className="text-xs text-slate-400">or drag and drop a PDF file here (up to {maxSizeLabel})</span>
        </div>

        <div className="mt-8 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Processed locally on your machine
        </div>
      </div>
    </div>
  );
}
