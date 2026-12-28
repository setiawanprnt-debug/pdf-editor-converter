import {
  LineCapStyle,
  PDFDocument,
  PDFFont,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import type { PDFDocumentProxy, PageViewport } from 'pdfjs-dist';
import {
  EditorDocumentState,
  PdfFontFamily,
  ShapeAnnotation,
  TextAnnotation,
} from '../types/pdf';
import { hexToRgbNormalized } from './format';

function getStandardFontKey(
  family: PdfFontFamily,
  bold: boolean,
  italic: boolean
): StandardFonts {
  if (family === 'TimesRoman') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family === 'Courier') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

function toPdfColor(hex: string) {
  const { r, g, b } = hexToRgbNormalized(hex);
  return rgb(r, g, b);
}

function toPdfRect(
  viewport: PageViewport,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const [x1, y1] = viewport.convertToPdfPoint(x, y);
  const [x2, y2] = viewport.convertToPdfPoint(x + width, y + height);
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const rawParagraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  const usableWidth = Math.max(20, maxWidth);

  for (const para of rawParagraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= usableWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export async function exportEditedPdf(
  originalBytes: Uint8Array,
  pdfProxy: PDFDocumentProxy,
  state: EditorDocumentState,
  options?: { skipOriginalMask?: boolean }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(new Uint8Array(originalBytes));
  const pages = pdfDoc.getPages();
  const fontCache = new Map<StandardFonts, PDFFont>();

  const getFont = async (
    family: PdfFontFamily,
    bold: boolean,
    italic: boolean
  ): Promise<PDFFont> => {
    const key = getStandardFontKey(family, bold, italic);
    let cached = fontCache.get(key);
    if (!cached) {
      cached = await pdfDoc.embedFont(key);
      fontCache.set(key, cached);
    }
    return cached;
  };

  // Precompute scale=1 viewports for accurate coordinate conversion
  const viewports: PageViewport[] = [];
  const totalRotations: number[] = [];
  for (let i = 0; i < pages.length; i++) {
    const jsPage = await pdfProxy.getPage(i + 1);
    const rotationDelta = state.rotationsByPage?.[i] ?? 0;
    const totalRotation = ((jsPage.rotate + rotationDelta) % 360 + 360) % 360;
    totalRotations.push(totalRotation);
    viewports.push(jsPage.getViewport({ scale: 1, rotation: totalRotation }));
  }

  for (const item of state.annotations) {
    const page = pages[item.pageIndex];
    const viewport = viewports[item.pageIndex];
    const totalRotation = totalRotations[item.pageIndex] ?? 0;
    if (!page || !viewport) continue;

    if (item.kind === 'text' || item.kind === 'editText') {
      await drawTextAnnotation(
        page,
        viewport,
        item,
        getFont,
        options?.skipOriginalMask,
        totalRotation
      );
    } else if (item.kind === 'draw' || item.kind === 'highlight') {
      const color = toPdfColor(item.color);
      for (let i = 0; i < item.points.length - 1; i++) {
        const [sx, sy] = viewport.convertToPdfPoint(
          item.points[i].x,
          item.points[i].y
        );
        const [ex, ey] = viewport.convertToPdfPoint(
          item.points[i + 1].x,
          item.points[i + 1].y
        );
        page.drawLine({
          start: { x: sx, y: sy },
          end: { x: ex, y: ey },
          thickness: item.strokeWidth,
          color,
          opacity: item.opacity,
          lineCap: LineCapStyle.Round,
        });
      }
    } else if (item.kind === 'shape') {
      drawShapeAnnotation(page, viewport, item);
    } else if (item.kind === 'redact') {
      const rect = toPdfRect(viewport, item.x, item.y, item.width, item.height);
      page.drawRectangle({
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        color: toPdfColor(item.color || '#000000'),
        opacity: 1,
      });
    } else if (item.kind === 'image') {
      const rect = toPdfRect(viewport, item.x, item.y, item.width, item.height);
      const base64 = item.dataUrl.split(',')[1] || '';
      const raw = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const embedded =
        item.mimeType === 'image/png'
          ? await pdfDoc.embedPng(raw)
          : await pdfDoc.embedJpg(raw);
      page.drawImage(embedded, {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      });
    }
  }

  // Apply watermark
  if (state.watermark.enabled && state.watermark.text.trim()) {
    const wmFont = await getFont('Helvetica', true, false);
    const wmColor = toPdfColor(state.watermark.color);
    const targetIndices =
      state.watermark.scope === 'all'
        ? pages.map((_, idx) => idx)
        : [state.watermark.pageIndex];

    for (const idx of targetIndices) {
      const page = pages[idx];
      const viewport = viewports[idx];
      if (!page || !viewport) continue;

      const textWidth = wmFont.widthOfTextAtSize(
        state.watermark.text,
        state.watermark.fontSize
      );
      const [cx, cy] = viewport.convertToPdfPoint(
        viewport.width / 2,
        viewport.height / 2
      );
      const rad = (state.watermark.rotation * Math.PI) / 180;
      const offsetX = -(textWidth / 2) * Math.cos(rad);
      const offsetY = -(textWidth / 2) * Math.sin(rad);

      page.drawText(state.watermark.text, {
        x: cx + offsetX,
        y: cy + offsetY,
        size: state.watermark.fontSize,
        font: wmFont,
        color: wmColor,
        opacity: state.watermark.opacity,
        rotate: degrees(state.watermark.rotation),
      });
    }
  }

  // Apply crops
  for (const [pageIdxStr, crop] of Object.entries(state.cropsByPage)) {
    const idx = Number(pageIdxStr);
    const page = pages[idx];
    const viewport = viewports[idx];
    if (!page || !viewport) continue;
    const rect = toPdfRect(viewport, crop.x, crop.y, crop.width, crop.height);
    if (rect.width >= 20 && rect.height >= 20) {
      page.setCropBox(rect.x, rect.y, rect.width, rect.height);
    }
  }

  // Apply page rotations
  for (const [pageIdxStr, delta] of Object.entries(state.rotationsByPage ?? {})) {
    const idx = Number(pageIdxStr);
    const page = pages[idx];
    if (!page || !delta) continue;
    const nextAngle = ((page.getRotation().angle + delta) % 360 + 360) % 360;
    page.setRotation(degrees(nextAngle));
  }

  return await pdfDoc.save();
}

async function drawTextAnnotation(
  page: ReturnType<PDFDocument['getPages']>[number],
  viewport: PageViewport,
  item: TextAnnotation,
  getFont: (f: PdfFontFamily, b: boolean, i: boolean) => Promise<PDFFont>,
  skipOriginalMask = false,
  totalRotation = 0
) {
  if (
    !skipOriginalMask &&
    item.kind === 'editText' &&
    item.originalRect &&
    item.coverOriginal !== false
  ) {
    const pad = 0.25;
    const coverRect = toPdfRect(
      viewport,
      item.originalRect.x - pad,
      item.originalRect.y - pad,
      item.originalRect.width + pad * 2,
      item.originalRect.height + pad * 2
    );
    page.drawRectangle({
      x: coverRect.x,
      y: coverRect.y,
      width: coverRect.width,
      height: coverRect.height,
      color: rgb(1, 1, 1),
    });
  }

  const rect = toPdfRect(viewport, item.x, item.y, item.width, item.height);

  if (item.bgColor && item.bgColor !== 'transparent') {
    page.drawRectangle({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      color: toPdfColor(item.bgColor),
    });
  }

  const font = await getFont(item.fontFamily, item.bold, item.italic);
  const color = toPdfColor(item.color);
  const lines = wrapTextLines(item.text, font, item.fontSize, item.width);
  const lineHeight = item.fontSize * 1.15;

  if (totalRotation === 0) {
    const topY = rect.y + rect.height;
    lines.forEach((line, idx) => {
      const baselineY = topY - item.fontSize * 0.88 - idx * lineHeight;
      page.drawText(line, {
        x: rect.x,
        y: baselineY,
        size: item.fontSize,
        font,
        color,
      });
    });
  } else {
    lines.forEach((line, idx) => {
      const [bx, by] = viewport.convertToPdfPoint(
        item.x,
        item.y + item.fontSize * 0.88 + idx * lineHeight
      );
      page.drawText(line, {
        x: bx,
        y: by,
        size: item.fontSize,
        font,
        color,
        rotate: degrees(totalRotation),
      });
    });
  }
}

function drawShapeAnnotation(
  page: ReturnType<PDFDocument['getPages']>[number],
  viewport: PageViewport,
  item: ShapeAnnotation
) {
  const strokeColor = toPdfColor(item.strokeColor);
  const hasFill = item.fillColor && item.fillColor !== 'transparent';
  const fillColor = hasFill ? toPdfColor(item.fillColor) : undefined;

  if (item.shape === 'rect') {
    const rect = toPdfRect(viewport, item.x, item.y, item.width, item.height);
    page.drawRectangle({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      borderColor: strokeColor,
      borderWidth: item.strokeWidth,
      borderOpacity: item.opacity,
      color: fillColor,
      opacity: hasFill ? item.opacity * 0.35 : undefined,
    });
  } else if (item.shape === 'ellipse') {
    const rect = toPdfRect(viewport, item.x, item.y, item.width, item.height);
    page.drawEllipse({
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      xScale: Math.max(1, rect.width / 2),
      yScale: Math.max(1, rect.height / 2),
      borderColor: strokeColor,
      borderWidth: item.strokeWidth,
      borderOpacity: item.opacity,
      color: fillColor,
      opacity: hasFill ? item.opacity * 0.35 : undefined,
    });
  } else {
    const [sx, sy] = viewport.convertToPdfPoint(
      item.x1 ?? item.x,
      item.y1 ?? item.y
    );
    const [ex, ey] = viewport.convertToPdfPoint(
      item.x2 ?? item.x + item.width,
      item.y2 ?? item.y + item.height
    );
    page.drawLine({
      start: { x: sx, y: sy },
      end: { x: ex, y: ey },
      thickness: item.strokeWidth,
      color: strokeColor,
      opacity: item.opacity,
      lineCap: LineCapStyle.Round,
    });

    if (item.shape === 'arrow') {
      const angle = Math.atan2(ey - sy, ex - sx);
      const headLen = Math.max(10, item.strokeWidth * 4);
      const wing1 = {
        x: ex - headLen * Math.cos(angle - Math.PI / 6),
        y: ey - headLen * Math.sin(angle - Math.PI / 6),
      };
      const wing2 = {
        x: ex - headLen * Math.cos(angle + Math.PI / 6),
        y: ey - headLen * Math.sin(angle + Math.PI / 6),
      };
      page.drawLine({
        start: { x: ex, y: ey },
        end: wing1,
        thickness: item.strokeWidth,
        color: strokeColor,
        opacity: item.opacity,
        lineCap: LineCapStyle.Round,
      });
      page.drawLine({
        start: { x: ex, y: ey },
        end: wing2,
        thickness: item.strokeWidth,
        color: strokeColor,
        opacity: item.opacity,
        lineCap: LineCapStyle.Round,
      });
    }
  }
}
