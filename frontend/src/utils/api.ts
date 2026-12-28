import JSZip from 'jszip';
import {
  CompressionLevel,
  ConversionResult,
  ConvertTarget,
  ExcelMode,
} from '../types/pdf';

<<<<<<< HEAD
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
=======
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
>>>>>>> 2eaccd423cb1b96031e85eb85602017fbefa7a23
}

async function postFormForResult(
  endpoint: string,
  formData: FormData,
  target: ConvertTarget | 'compress'
): Promise<ConversionResult> {
  const res = await fetch(apiUrl(endpoint), {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const json = await res.json();
      if (json?.detail) message = String(json.detail);
    } catch {
      const text = await res.text().catch(() => '');
      if (text) message = text;
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  const filename =
    res.headers.get('X-Output-Filename') ||
    parseFilenameFromDisposition(res.headers.get('Content-Disposition')) ||
    'output';

  let summary: Record<string, unknown> = {};
  const rawSummary = res.headers.get('X-Conversion-Summary');
  if (rawSummary) {
    try {
      summary = JSON.parse(rawSummary);
    } catch {
      summary = {};
    }
  }

  let jpgPreviews: Array<{ name: string; url: string; blob: Blob }> | undefined;
  if (target === 'jpg') {
    if (filename.toLowerCase().endsWith('.zip')) {
      const zip = await JSZip.loadAsync(blob);
      const entries = Object.values(zip.files)
        .filter((f) => !f.dir && /\.(jpe?g|png)$/i.test(f.name))
        .sort((a, b) => a.name.localeCompare(b.name));
      jpgPreviews = await Promise.all(
        entries.map(async (entry) => {
          const imgBlob = await entry.async('blob');
          return {
            name: entry.name,
            blob: imgBlob,
            url: URL.createObjectURL(imgBlob),
          };
        })
      );
    } else {
      jpgPreviews = [
        {
          name: filename,
          blob,
          url: URL.createObjectURL(blob),
        },
      ];
    }
  }

  return { blob, filename, summary, target, jpgPreviews };
}

function parseFilenameFromDisposition(disposition: string | null): string | null {
  if (!disposition) return null;
  const match = disposition.match(/filename="([^"]+)"/i);
  return match ? match[1] : null;
}

export async function convertPdfToJpg(
  bytes: Uint8Array,
  fileName: string,
  options: { dpi: number; quality: number; pageRange: string }
): Promise<ConversionResult> {
  const form = new FormData();
  const copy = new Uint8Array(bytes);
  form.append('file', new Blob([copy], { type: 'application/pdf' }), fileName);
  form.append('dpi', String(options.dpi));
  form.append('quality', String(options.quality));
  form.append('page_range', options.pageRange || 'all');
  return postFormForResult('/api/convert/jpg', form, 'jpg');
}

export async function convertPdfToWord(
  bytes: Uint8Array,
  fileName: string,
  options: { pageRange: string }
): Promise<ConversionResult> {
  const form = new FormData();
  const copy = new Uint8Array(bytes);
  form.append('file', new Blob([copy], { type: 'application/pdf' }), fileName);
  form.append('page_range', options.pageRange || 'all');
  return postFormForResult('/api/convert/word', form, 'word');
}

export async function convertPdfToExcel(
  bytes: Uint8Array,
  fileName: string,
  options: { mode: ExcelMode; pageRange: string }
): Promise<ConversionResult> {
  const form = new FormData();
  const copy = new Uint8Array(bytes);
  form.append('file', new Blob([copy], { type: 'application/pdf' }), fileName);
  form.append('mode', options.mode);
  form.append('page_range', options.pageRange || 'all');
  return postFormForResult('/api/convert/excel', form, 'excel');
}

export async function compressPdfFile(
  bytes: Uint8Array,
  fileName: string,
  level: CompressionLevel
): Promise<ConversionResult> {
  const form = new FormData();
  const copy = new Uint8Array(bytes);
  form.append('file', new Blob([copy], { type: 'application/pdf' }), fileName);
  form.append('level', level);
  return postFormForResult('/api/compress', form, 'compress');
}

export interface TextRemovalRect {
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function removeTextRegionsFromPdf(
  bytes: Uint8Array,
  fileName: string,
  rects: TextRemovalRect[]
): Promise<Uint8Array> {
  if (rects.length === 0) return bytes;
  const form = new FormData();
  const copy = new Uint8Array(bytes);
  form.append('file', new Blob([copy], { type: 'application/pdf' }), fileName);
  form.append('rects_json', JSON.stringify(rects));

  const res = await fetch(apiUrl('/api/edit/remove-text'), {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    let message = `Text removal request failed (${res.status})`;
    try {
      const json = await res.json();
      if (json?.detail) message = String(json.detail);
    } catch {
      const text = await res.text().catch(() => '');
      if (text) message = text;
    }
    console.error('[removeTextRegionsFromPdf]', message);
    throw new Error(message);
  }

  const buffer = await res.arrayBuffer();
  return new Uint8Array(buffer);
}
