export type AppSection = 'edit' | 'compress' | 'convert';

export type EditorTool =
  | 'select'
  | 'hand'
  | 'editText'
  | 'addText'
  | 'draw'
  | 'highlight'
  | 'shape'
  | 'redact'
  | 'image'
  | 'watermark'
  | 'crop'
  | 'rotate';

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow';

export type PdfFontFamily = 'Helvetica' | 'TimesRoman' | 'Courier';

export interface BaseAnnotation {
  id: string;
  pageIndex: number;
}

export interface TextAnnotation extends BaseAnnotation {
  kind: 'text' | 'editText';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  color: string;
  fontFamily: PdfFontFamily;
  bold: boolean;
  italic: boolean;
  bgColor?: string;
  coverOriginal?: boolean;
  originalRect?: { x: number; y: number; width: number; height: number };
}

export interface PathAnnotation extends BaseAnnotation {
  kind: 'draw' | 'highlight';
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeWidth: number;
  opacity: number;
}

export interface ShapeAnnotation extends BaseAnnotation {
  kind: 'shape';
  shape: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  opacity: number;
}

export interface RedactAnnotation extends BaseAnnotation {
  kind: 'redact';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface ImageAnnotation extends BaseAnnotation {
  kind: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg';
}

export type AnnotationItem =
  | TextAnnotation
  | PathAnnotation
  | ShapeAnnotation
  | RedactAnnotation
  | ImageAnnotation;

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  color: string;
  opacity: number;
  fontSize: number;
  rotation: number;
  scope: 'all' | 'current';
  pageIndex: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EditorDocumentState {
  annotations: AnnotationItem[];
  watermark: WatermarkConfig;
  cropsByPage: Record<number, CropRect>;
  rotationsByPage: Record<number, number>;
}

export interface DetectedTextBlock {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

export interface PdfFileRecord {
  name: string;
  size: number;
  bytes: Uint8Array;
  pageCount: number;
}

export type ConvertTarget = 'jpg' | 'word' | 'excel';
export type CompressionLevel = 'low' | 'medium' | 'high';
export type ExcelMode = 'per_page' | 'single_sheet' | 'tables_only';

export interface ConversionResult {
  blob: Blob;
  filename: string;
  summary: Record<string, unknown>;
  target: ConvertTarget | 'compress';
  jpgPreviews?: Array<{ name: string; url: string; blob: Blob }>;
}
