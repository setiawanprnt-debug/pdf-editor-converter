import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { DetectedTextBlock } from '../types/pdf';
import { uid } from './format';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export async function loadPdfDocument(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  // Always clone bytes so pdf.js worker transfer doesn't detach the caller's buffer
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  return await loadingTask.promise;
}

interface RawSpan {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  baselineY: number;
}

export async function extractTextBlocks(
  page: PDFPageProxy,
  rotation?: number
): Promise<DetectedTextBlock[]> {
  const viewport = page.getViewport({ scale: 1, rotation });
  const textContent = await page.getTextContent();

  const spans: RawSpan[] = [];
  for (const item of textContent.items) {
    if (!('str' in item) || !item.str || !item.str.trim()) continue;
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontSize = Math.max(6, Math.hypot(tx[2], tx[3]) || item.height || 12);
    const baselineY = tx[5];
    const x = tx[4];
    const y = baselineY - fontSize * 0.88;
    const width = Math.max(4, item.width);
    const height = Math.max(fontSize * 1.15, item.height || fontSize * 1.15);

    spans.push({
      text: item.str,
      x,
      y,
      width,
      height,
      fontSize,
      baselineY,
    });
  }

  // Sort top-to-bottom, then left-to-right
  spans.sort((a, b) => {
    if (Math.abs(a.baselineY - b.baselineY) > Math.min(a.fontSize, b.fontSize) * 0.45) {
      return a.baselineY - b.baselineY;
    }
    return a.x - b.x;
  });

  // Merge adjacent spans on the same line into coherent blocks
  const merged: DetectedTextBlock[] = [];
  for (const span of spans) {
    const prev = merged[merged.length - 1];
    const sameLine =
      prev &&
      Math.abs(prev.y + prev.fontSize * 0.88 - span.baselineY) <=
        Math.max(prev.fontSize, span.fontSize) * 0.45;
    const gap = prev ? span.x - (prev.x + prev.width) : Infinity;

    if (sameLine && gap >= -span.fontSize * 0.5 && gap <= span.fontSize * 1.5) {
      const needsSpace = gap > span.fontSize * 0.18 && !prev.text.endsWith(' ') && !span.text.startsWith(' ');
      const newRight = Math.max(prev.x + prev.width, span.x + span.width);
      const newLeft = Math.min(prev.x, span.x);
      const newTop = Math.min(prev.y, span.y);
      const newBottom = Math.max(prev.y + prev.height, span.y + span.height);

      prev.text = prev.text + (needsSpace ? ' ' : '') + span.text;
      prev.x = newLeft;
      prev.y = newTop;
      prev.width = newRight - newLeft;
      prev.height = newBottom - newTop;
      prev.fontSize = Math.round(((prev.fontSize + span.fontSize) / 2) * 10) / 10;
    } else {
      merged.push({
        id: uid('txtblk'),
        text: span.text,
        x: span.x,
        y: span.y,
        width: span.width,
        height: span.height,
        fontSize: Math.round(span.fontSize * 10) / 10,
      });
    }
  }

  return merged;
}
