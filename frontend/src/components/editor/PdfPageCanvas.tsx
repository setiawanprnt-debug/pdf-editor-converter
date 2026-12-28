import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  AnnotationItem,
  CropRect,
  DetectedTextBlock,
  EditorTool,
  PathAnnotation,
  RedactAnnotation,
  ShapeAnnotation,
  TextAnnotation,
  WatermarkConfig,
} from '../../types/pdf';
import { uid } from '../../utils/format';
import { extractTextBlocks } from '../../utils/pdfLoader';
import { ToolOptions } from './EditorToolbar';

interface PdfPageCanvasProps {
  pdfProxy: PDFDocumentProxy;
  pageIndex: number;
  zoom: number;
  rotationDelta?: number;
  activeTool: EditorTool;
  toolOptions: ToolOptions;
  annotations: AnnotationItem[];
  selectedId: string | null;
  watermark: WatermarkConfig;
  cropRect?: CropRect;
  originalTextRemoved?: boolean;
  onSelectAnnotation: (id: string | null) => void;
  onAddAnnotation: (item: AnnotationItem) => void;
  onUpdateAnnotation: (id: string, patch: Partial<AnnotationItem>, recordHistory?: boolean) => void;
  onSetCropRect: (pageIndex: number, rect: CropRect) => void;
  onPageVisible: (pageIndex: number) => void;
}

type DragAction =
  | { kind: 'move'; id: string; startPt: { x: number; y: number }; orig: AnnotationItem }
  | { kind: 'resize'; id: string; startPt: { x: number; y: number }; orig: AnnotationItem }
  | { kind: 'draw'; points: Array<{ x: number; y: number }> }
  | { kind: 'box'; startPt: { x: number; y: number }; currentPt: { x: number; y: number } };

export function PdfPageCanvas({
  pdfProxy,
  pageIndex,
  zoom,
  rotationDelta = 0,
  activeTool,
  toolOptions,
  annotations,
  selectedId,
  watermark,
  cropRect,
  originalTextRemoved = false,
  onSelectAnnotation,
  onAddAnnotation,
  onUpdateAnnotation,
  onSetCropRect,
  onPageVisible,
}: PdfPageCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const [baseSize, setBaseSize] = useState<{ width: number; height: number }>({
    width: 612,
    height: 792,
  });
  const [textBlocks, setTextBlocks] = useState<DetectedTextBlock[]>([]);
  const [hoveredBlockId, setHoveredBlockId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [dragAction, setDragAction] = useState<DragAction | null>(null);
  const [draftOverride, setDraftOverride] = useState<AnnotationItem | null>(null);

  // Track visibility for page indicator
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && entries[0].intersectionRatio > 0.35) {
          onPageVisible(pageIndex);
        }
      },
      { threshold: [0.35, 0.65] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageIndex, onPageVisible]);

  // Render PDF page & extract text blocks
  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    (async () => {
      const page = await pdfProxy.getPage(pageIndex + 1);
      if (cancelled) return;

      const totalRotation = (page.rotate + rotationDelta) % 360;
      const baseViewport = page.getViewport({ scale: 1, rotation: totalRotation });
      setBaseSize({ width: baseViewport.width, height: baseViewport.height });

      const dpr = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: zoom * dpr, rotation: totalRotation });

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${baseViewport.width * zoom}px`;
      canvas.style.height = `${baseViewport.height * zoom}px`;

      renderTask = page.render({ canvasContext: ctx, viewport });
      try {
        await renderTask.promise;
      } catch {
        // Ignore cancelled renders
      }

      if (!cancelled) {
        const blocks = await extractTextBlocks(page, totalRotation);
        if (!cancelled) setTextBlocks(blocks);
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfProxy, pageIndex, zoom, rotationDelta]);

  const getPdfPoint = (e: React.PointerEvent): { x: number; y: number } => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(baseSize.width, (e.clientX - rect.left) / zoom)),
      y: Math.max(0, Math.min(baseSize.height, (e.clientY - rect.top) / zoom)),
    };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool === 'hand') return;
    if (e.button !== 0) return;

    const target = e.target as HTMLElement;
    // Let textarea clicks work naturally
    if (target.tagName === 'TEXTAREA') return;

    const pt = getPdfPoint(e);

    if (activeTool === 'select' || activeTool === 'editText') {
      if (target === overlayRef.current) {
        onSelectAnnotation(null);
        setEditingTextId(null);
      }
      return;
    }

    if (activeTool === 'addText') {
      const id = uid('txt');
      const item: TextAnnotation = {
        id,
        pageIndex,
        kind: 'text',
        x: Math.min(pt.x, Math.max(0, baseSize.width - 160)),
        y: Math.min(pt.y, Math.max(0, baseSize.height - 40)),
        width: 180,
        height: Math.max(28, toolOptions.fontSize * 1.6),
        text: 'New Text',
        fontSize: toolOptions.fontSize,
        color: toolOptions.textColor,
        fontFamily: toolOptions.fontFamily,
        bold: toolOptions.bold,
        italic: toolOptions.italic,
      };
      onAddAnnotation(item);
      onSelectAnnotation(id);
      setEditingTextId(id);
      return;
    }

    if (activeTool === 'draw' || activeTool === 'highlight') {
      overlayRef.current?.setPointerCapture(e.pointerId);
      setDragAction({ kind: 'draw', points: [pt] });
      return;
    }

    if (activeTool === 'shape' || activeTool === 'redact' || activeTool === 'crop') {
      overlayRef.current?.setPointerCapture(e.pointerId);
      setDragAction({ kind: 'box', startPt: pt, currentPt: pt });
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragAction) return;
    const pt = getPdfPoint(e);

    if (dragAction.kind === 'draw') {
      const last = dragAction.points[dragAction.points.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.5) {
        setDragAction({ kind: 'draw', points: [...dragAction.points, pt] });
      }
      return;
    }

    if (dragAction.kind === 'box') {
      setDragAction({ ...dragAction, currentPt: pt });
      return;
    }

    if (dragAction.kind === 'move') {
      const dx = pt.x - dragAction.startPt.x;
      const dy = pt.y - dragAction.startPt.y;
      const orig = dragAction.orig;

      if (orig.kind === 'draw' || orig.kind === 'highlight') {
        setDraftOverride({
          ...orig,
          points: orig.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
        });
      } else if (orig.kind === 'shape' && (orig.shape === 'line' || orig.shape === 'arrow')) {
        setDraftOverride({
          ...orig,
          x: orig.x + dx,
          y: orig.y + dy,
          x1: (orig.x1 ?? orig.x) + dx,
          y1: (orig.y1 ?? orig.y) + dy,
          x2: (orig.x2 ?? orig.x + orig.width) + dx,
          y2: (orig.y2 ?? orig.y + orig.height) + dy,
        });
      } else if ('x' in orig && 'y' in orig) {
        setDraftOverride({
          ...orig,
          x: orig.x + dx,
          y: orig.y + dy,
        });
      }
      return;
    }

    if (dragAction.kind === 'resize') {
      const dx = pt.x - dragAction.startPt.x;
      const dy = pt.y - dragAction.startPt.y;
      const orig = dragAction.orig;
      if ('width' in orig && 'height' in orig) {
        setDraftOverride({
          ...orig,
          width: Math.max(24, orig.width + dx),
          height: Math.max(18, orig.height + dy),
        } as AnnotationItem);
      }
    }
  };

  const handleOverlayPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragAction) return;
    if (overlayRef.current?.hasPointerCapture(e.pointerId)) {
      overlayRef.current.releasePointerCapture(e.pointerId);
    }

    if (dragAction.kind === 'draw') {
      if (dragAction.points.length >= 2) {
        const item: PathAnnotation = {
          id: uid(activeTool),
          pageIndex,
          kind: activeTool === 'highlight' ? 'highlight' : 'draw',
          points: dragAction.points,
          color:
            activeTool === 'highlight'
              ? toolOptions.highlightColor
              : toolOptions.drawColor,
          strokeWidth:
            activeTool === 'highlight'
              ? toolOptions.highlightWidth
              : toolOptions.drawWidth,
          opacity: activeTool === 'highlight' ? 0.38 : 1,
        };
        onAddAnnotation(item);
      }
    } else if (dragAction.kind === 'box') {
      const { startPt, currentPt } = dragAction;
      const x = Math.min(startPt.x, currentPt.x);
      const y = Math.min(startPt.y, currentPt.y);
      const width = Math.abs(currentPt.x - startPt.x);
      const height = Math.abs(currentPt.y - startPt.y);

      if (Math.hypot(currentPt.x - startPt.x, currentPt.y - startPt.y) >= 8) {
        if (activeTool === 'shape') {
          const item: ShapeAnnotation = {
            id: uid('shp'),
            pageIndex,
            kind: 'shape',
            shape: toolOptions.shapeKind,
            x,
            y,
            width: Math.max(4, width),
            height: Math.max(4, height),
            x1: startPt.x,
            y1: startPt.y,
            x2: currentPt.x,
            y2: currentPt.y,
            strokeColor: toolOptions.shapeStroke,
            fillColor: toolOptions.shapeFill,
            strokeWidth: toolOptions.shapeWidth,
            opacity: 1,
          };
          onAddAnnotation(item);
          onSelectAnnotation(item.id);
        } else if (activeTool === 'redact' && width >= 6 && height >= 6) {
          const item: RedactAnnotation = {
            id: uid('red'),
            pageIndex,
            kind: 'redact',
            x,
            y,
            width,
            height,
            color: '#000000',
          };
          onAddAnnotation(item);
          onSelectAnnotation(item.id);
        } else if (activeTool === 'crop' && width >= 24 && height >= 24) {
          onSetCropRect(pageIndex, { x, y, width, height });
        }
      }
    } else if ((dragAction.kind === 'move' || dragAction.kind === 'resize') && draftOverride) {
      onUpdateAnnotation(dragAction.id, draftOverride, true);
    }

    setDragAction(null);
    setDraftOverride(null);
  };

  const handleEditTextBlockClick = (block: DetectedTextBlock, e: React.MouseEvent) => {
    e.stopPropagation();
    const id = uid('edittxt');
    const item: TextAnnotation = {
      id,
      pageIndex,
      kind: 'editText',
      x: block.x,
      y: block.y,
      width: Math.max(24, block.width + 2),
      height: block.height,
      text: block.text,
      fontSize: Math.max(8, Math.round(block.fontSize)),
      color: toolOptions.textColor,
      fontFamily: toolOptions.fontFamily,
      bold: false,
      italic: false,
      bgColor: 'transparent',
      coverOriginal: true,
      originalRect: {
        x: block.x,
        y: block.y,
        width: block.width,
        height: block.height,
      },
    };
    onAddAnnotation(item);
    onSelectAnnotation(id);
    setEditingTextId(id);
  };

  const displayedAnnotations = annotations.map((a) =>
    draftOverride && draftOverride.id === a.id ? draftOverride : a
  );

  const showWatermark =
    watermark.enabled &&
    watermark.text.trim() &&
    (watermark.scope === 'all' || watermark.pageIndex === pageIndex);

  const cursorClass =
    activeTool === 'hand'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'draw' ||
        activeTool === 'highlight' ||
        activeTool === 'shape' ||
        activeTool === 'redact' ||
        activeTool === 'crop'
      ? 'cursor-crosshair'
      : activeTool === 'addText' || activeTool === 'editText'
      ? 'cursor-text'
      : 'cursor-default';

  const scaledW = baseSize.width * zoom;
  const scaledH = baseSize.height * zoom;

  return (
    <div ref={containerRef} className="flex flex-col items-center">
      <div
        className="relative bg-white shadow-md ring-1 ring-slate-300/80 select-none"
        style={{ width: scaledW, height: scaledH }}
      >
        <canvas ref={canvasRef} className="block" />

        {/* Interactive Overlay */}
        <div
          ref={overlayRef}
          onPointerDown={handleOverlayPointerDown}
          onPointerMove={handleOverlayPointerMove}
          onPointerUp={handleOverlayPointerUp}
          className={`absolute inset-0 overflow-hidden ${cursorClass}`}
        >
          {/* SVG Layer: Paths, Shapes, Draft Previews */}
          <svg
            width={scaledW}
            height={scaledH}
            viewBox={`0 0 ${baseSize.width} ${baseSize.height}`}
            className="pointer-events-none absolute inset-0"
          >
            <defs>
              <marker
                id={`arrowhead-${pageIndex}`}
                markerWidth="8"
                markerHeight="6"
                refX="7"
                refY="3"
                orient="auto"
              >
                <polygon points="0 0, 8 3, 0 6" fill="context-stroke" />
              </marker>
            </defs>

            {displayedAnnotations.map((item) => {
              if (item.kind === 'draw' || item.kind === 'highlight') {
                const d = item.points
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                  .join(' ');
                return (
                  <path
                    key={item.id}
                    d={d}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={item.strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={item.opacity}
                  />
                );
              }
              if (item.kind === 'shape') {
                const fill =
                  item.fillColor && item.fillColor !== 'transparent'
                    ? item.fillColor
                    : 'none';
                const fillOpacity = fill !== 'none' ? 0.35 : 1;
                if (item.shape === 'rect') {
                  return (
                    <rect
                      key={item.id}
                      x={item.x}
                      y={item.y}
                      width={item.width}
                      height={item.height}
                      stroke={item.strokeColor}
                      strokeWidth={item.strokeWidth}
                      fill={fill}
                      fillOpacity={fillOpacity}
                    />
                  );
                }
                if (item.shape === 'ellipse') {
                  return (
                    <ellipse
                      key={item.id}
                      cx={item.x + item.width / 2}
                      cy={item.y + item.height / 2}
                      rx={item.width / 2}
                      ry={item.height / 2}
                      stroke={item.strokeColor}
                      strokeWidth={item.strokeWidth}
                      fill={fill}
                      fillOpacity={fillOpacity}
                    />
                  );
                }
                return (
                  <line
                    key={item.id}
                    x1={item.x1 ?? item.x}
                    y1={item.y1 ?? item.y}
                    x2={item.x2 ?? item.x + item.width}
                    y2={item.y2 ?? item.y + item.height}
                    stroke={item.strokeColor}
                    strokeWidth={item.strokeWidth}
                    strokeLinecap="round"
                    markerEnd={
                      item.shape === 'arrow' ? `url(#arrowhead-${pageIndex})` : undefined
                    }
                  />
                );
              }
              return null;
            })}

            {/* Active Freehand Draw Preview */}
            {dragAction?.kind === 'draw' && dragAction.points.length >= 2 && (
              <path
                d={dragAction.points
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                  .join(' ')}
                fill="none"
                stroke={
                  activeTool === 'highlight'
                    ? toolOptions.highlightColor
                    : toolOptions.drawColor
                }
                strokeWidth={
                  activeTool === 'highlight'
                    ? toolOptions.highlightWidth
                    : toolOptions.drawWidth
                }
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={activeTool === 'highlight' ? 0.38 : 1}
              />
            )}

            {/* Active Box / Shape / Redact / Crop Preview */}
            {dragAction?.kind === 'box' && (
              <BoxPreview
                tool={activeTool}
                toolOptions={toolOptions}
                start={dragAction.startPt}
                end={dragAction.currentPt}
              />
            )}
          </svg>

          {/* Detected PDF Text Blocks for Edit Text Tool */}
          {activeTool === 'editText' &&
            textBlocks.map((block) => (
              <div
                key={block.id}
                onMouseEnter={() => setHoveredBlockId(block.id)}
                onMouseLeave={() => setHoveredBlockId(null)}
                onClick={(e) => handleEditTextBlockClick(block, e)}
                title="Click to edit this text"
                style={{
                  left: block.x * zoom,
                  top: block.y * zoom,
                  width: block.width * zoom,
                  height: block.height * zoom,
                }}
                className={`absolute rounded-xs transition ${
                  hoveredBlockId === block.id
                    ? 'border border-blue-500 bg-blue-500/10'
                    : 'border border-dashed border-blue-300/60 hover:border-blue-500'
                }`}
              />
            ))}

          {/* Interactive DOM Annotations (Text, EditText, Redact, Image, & Selection Handles) */}
          {displayedAnnotations.map((item) => {
            const isSelected = selectedId === item.id;
            const canDrag = activeTool === 'select' || activeTool === 'editText' || activeTool === 'addText';

            if (item.kind === 'text' || item.kind === 'editText') {
              const isEditing = editingTextId === item.id;
              const fontCss =
                item.fontFamily === 'TimesRoman'
                  ? 'Georgia, "Times New Roman", serif'
                  : item.fontFamily === 'Courier'
                  ? '"Courier New", monospace'
                  : 'Helvetica, Arial, sans-serif';
              const boxBg =
                item.bgColor && item.bgColor !== 'transparent'
                  ? item.bgColor
                  : 'transparent';

              const startMoveDrag = (e: React.PointerEvent) => {
                if (!canDrag) return;
                e.stopPropagation();
                e.preventDefault();
                onSelectAnnotation(item.id);
                setEditingTextId(null);
                overlayRef.current?.setPointerCapture(e.pointerId);
                setDragAction({
                  kind: 'move',
                  id: item.id,
                  startPt: getPdfPoint(e),
                  orig: item,
                });
              };

              return (
                <div key={item.id}>
                  {/* Fallback tight white mask only if backend text removal is unavailable */}
                  {!originalTextRemoved &&
                    item.kind === 'editText' &&
                    item.originalRect &&
                    item.coverOriginal !== false && (
                      <div
                        style={{
                          left: item.originalRect.x * zoom,
                          top: item.originalRect.y * zoom,
                          width: item.originalRect.width * zoom,
                          height: item.originalRect.height * zoom,
                          backgroundColor: '#ffffff',
                        }}
                        className="pointer-events-none absolute"
                      />
                    )}
                  <div
                    onPointerDown={(e) => {
                      if (!canDrag) return;
                      if ((e.target as HTMLElement).tagName === 'TEXTAREA') {
                        e.stopPropagation();
                        onSelectAnnotation(item.id);
                        return;
                      }
                      startMoveDrag(e);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onSelectAnnotation(item.id);
                      setEditingTextId(item.id);
                    }}
                    style={{
                      left: item.x * zoom,
                      top: item.y * zoom,
                      width: item.width * zoom,
                      minHeight: item.height * zoom,
                      backgroundColor: boxBg,
                    }}
                    className={`absolute rounded-[2px] ${
                      isSelected
                        ? 'z-10 ring-1.5 ring-blue-500'
                        : 'hover:ring-1 hover:ring-blue-400'
                    } ${!isEditing && canDrag ? 'cursor-move' : ''}`}
                  >
                    {/* Always-accessible drag handle pill when selected */}
                    {isSelected && canDrag && (
                      <button
                        type="button"
                        onPointerDown={startMoveDrag}
                        title="Drag to move text"
                        className="absolute -top-5 left-0 inline-flex h-4.5 cursor-move items-center gap-0.5 rounded-t-sm bg-blue-600 px-1.5 text-[10px] font-medium leading-none text-white shadow-xs select-none"
                      >
                        ⋮⋮ Move
                      </button>
                    )}

                    {isEditing ? (
                      <textarea
                        autoFocus
                        value={item.text}
                        onChange={(e) =>
                          onUpdateAnnotation(item.id, { text: e.target.value }, false)
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setEditingTextId(null);
                          }
                        }}
                        style={{
                          fontFamily: fontCss,
                          fontSize: item.fontSize * zoom,
                          lineHeight: 1.15,
                          color: item.color,
                          fontWeight: item.bold ? 700 : 400,
                          fontStyle: item.italic ? 'italic' : 'normal',
                        }}
                        className="block h-full w-full resize-none overflow-hidden bg-transparent p-0 outline-none"
                      />
                    ) : (
                      <div
                        style={{
                          fontFamily: fontCss,
                          fontSize: item.fontSize * zoom,
                          lineHeight: 1.15,
                          color: item.color,
                          fontWeight: item.bold ? 700 : 400,
                          fontStyle: item.italic ? 'italic' : 'normal',
                        }}
                        className="whitespace-pre-wrap break-words p-0"
                      >
                        {item.text || ' '}
                      </div>
                    )}

                    {/* Resize handles (work even while editing) */}
                    {isSelected && canDrag && (
                      <>
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            overlayRef.current?.setPointerCapture(e.pointerId);
                            setDragAction({
                              kind: 'resize',
                              id: item.id,
                              startPt: getPdfPoint(e),
                              orig: item,
                            });
                          }}
                          title="Drag to resize"
                          className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-xs border border-white bg-blue-600"
                        />
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            overlayRef.current?.setPointerCapture(e.pointerId);
                            setDragAction({
                              kind: 'resize',
                              id: item.id,
                              startPt: getPdfPoint(e),
                              orig: item,
                            });
                          }}
                          title="Drag to adjust width"
                          className="absolute top-1/2 -right-1 h-4 w-2 -translate-y-1/2 cursor-ew-resize rounded-xs border border-white bg-blue-500"
                        />
                      </>
                    )}
                  </div>
                </div>
              );
            }

            if (item.kind === 'redact') {
              return (
                <div
                  key={item.id}
                  onPointerDown={(e) => {
                    if (activeTool !== 'select' && activeTool !== 'redact') return;
                    e.stopPropagation();
                    onSelectAnnotation(item.id);
                    overlayRef.current?.setPointerCapture(e.pointerId);
                    setDragAction({
                      kind: 'move',
                      id: item.id,
                      startPt: getPdfPoint(e),
                      orig: item,
                    });
                  }}
                  style={{
                    left: item.x * zoom,
                    top: item.y * zoom,
                    width: item.width * zoom,
                    height: item.height * zoom,
                    backgroundColor: item.color,
                  }}
                  className={`absolute ${isSelected ? 'ring-2 ring-blue-500' : ''}`}
                >
                  {isSelected && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        overlayRef.current?.setPointerCapture(e.pointerId);
                        setDragAction({
                          kind: 'resize',
                          id: item.id,
                          startPt: getPdfPoint(e),
                          orig: item,
                        });
                      }}
                      className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-xs border border-white bg-blue-600"
                    />
                  )}
                </div>
              );
            }

            if (item.kind === 'image') {
              return (
                <div
                  key={item.id}
                  onPointerDown={(e) => {
                    if (activeTool !== 'select' && activeTool !== 'image') return;
                    e.stopPropagation();
                    onSelectAnnotation(item.id);
                    overlayRef.current?.setPointerCapture(e.pointerId);
                    setDragAction({
                      kind: 'move',
                      id: item.id,
                      startPt: getPdfPoint(e),
                      orig: item,
                    });
                  }}
                  style={{
                    left: item.x * zoom,
                    top: item.y * zoom,
                    width: item.width * zoom,
                    height: item.height * zoom,
                  }}
                  className={`absolute ${
                    isSelected ? 'ring-2 ring-blue-500' : 'hover:ring-1 hover:ring-blue-300'
                  }`}
                >
                  <img
                    src={item.dataUrl}
                    alt="Inserted"
                    draggable={false}
                    className="h-full w-full object-fill"
                  />
                  {isSelected && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        overlayRef.current?.setPointerCapture(e.pointerId);
                        setDragAction({
                          kind: 'resize',
                          id: item.id,
                          startPt: getPdfPoint(e),
                          orig: item,
                        });
                      }}
                      className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-xs border border-white bg-blue-600"
                    />
                  )}
                </div>
              );
            }

            // Selectable hitboxes for shape & path annotations
            const box = getAnnotationBounds(item);
            return (
              <div
                key={item.id}
                onPointerDown={(e) => {
                  if (activeTool !== 'select') return;
                  e.stopPropagation();
                  onSelectAnnotation(item.id);
                  overlayRef.current?.setPointerCapture(e.pointerId);
                  setDragAction({
                    kind: 'move',
                    id: item.id,
                    startPt: getPdfPoint(e),
                    orig: item,
                  });
                }}
                style={{
                  left: box.x * zoom,
                  top: box.y * zoom,
                  width: Math.max(12, box.width * zoom),
                  height: Math.max(12, box.height * zoom),
                }}
                className={`absolute ${
                  activeTool === 'select' ? 'pointer-events-auto' : 'pointer-events-none'
                } ${isSelected ? 'ring-2 ring-blue-500 ring-offset-1' : ''}`}
              >
                {isSelected && item.kind === 'shape' && (item.shape === 'rect' || item.shape === 'ellipse') && (
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      overlayRef.current?.setPointerCapture(e.pointerId);
                      setDragAction({
                        kind: 'resize',
                        id: item.id,
                        startPt: getPdfPoint(e),
                        orig: item,
                      });
                    }}
                    className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-xs border border-white bg-blue-600"
                  />
                )}
              </div>
            );
          })}

          {/* Watermark Live Preview */}
          {showWatermark && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
              <span
                style={{
                  color: watermark.color,
                  opacity: watermark.opacity,
                  fontSize: watermark.fontSize * zoom,
                  transform: `rotate(${-watermark.rotation}deg)`,
                  fontWeight: 700,
                }}
                className="whitespace-nowrap select-none"
              >
                {watermark.text}
              </span>
            </div>
          )}

          {/* Crop Overlay Preview */}
          {cropRect && (
            <div
              style={{
                left: cropRect.x * zoom,
                top: cropRect.y * zoom,
                width: cropRect.width * zoom,
                height: cropRect.height * zoom,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.42)',
              }}
              className="pointer-events-none absolute border-2 border-dashed border-sky-400"
            />
          )}
        </div>
      </div>

      <span className="mt-2 text-[11px] font-medium text-slate-400">
        Page {pageIndex + 1}
      </span>
    </div>
  );
}

function getAnnotationBounds(item: AnnotationItem): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (item.kind === 'draw' || item.kind === 'highlight') {
    const xs = item.points.map((p) => p.x);
    const ys = item.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return {
      x: minX,
      y: minY,
      width: Math.max(8, Math.max(...xs) - minX),
      height: Math.max(8, Math.max(...ys) - minY),
    };
  }
  if (item.kind === 'shape' && (item.shape === 'line' || item.shape === 'arrow')) {
    const x1 = item.x1 ?? item.x;
    const y1 = item.y1 ?? item.y;
    const x2 = item.x2 ?? item.x + item.width;
    const y2 = item.y2 ?? item.y + item.height;
    return {
      x: Math.min(x1, x2) - 4,
      y: Math.min(y1, y2) - 4,
      width: Math.abs(x2 - x1) + 8,
      height: Math.abs(y2 - y1) + 8,
    };
  }
  if ('x' in item && 'y' in item && 'width' in item && 'height' in item) {
    return { x: item.x, y: item.y, width: item.width, height: item.height };
  }
  return { x: 0, y: 0, width: 0, height: 0 };
}

function BoxPreview({
  tool,
  toolOptions,
  start,
  end,
}: {
  tool: EditorTool;
  toolOptions: ToolOptions;
  start: { x: number; y: number };
  end: { x: number; y: number };
}) {
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  const w = Math.abs(end.x - start.x);
  const h = Math.abs(end.y - start.y);

  if (tool === 'redact') {
    return <rect x={x} y={y} width={w} height={h} fill="#000000" opacity={0.85} />;
  }
  if (tool === 'crop') {
    return (
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill="rgba(56,189,248,0.12)"
        stroke="#0284c7"
        strokeWidth={2}
        strokeDasharray="6 4"
      />
    );
  }
  if (tool === 'shape') {
    if (toolOptions.shapeKind === 'rect') {
      return (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          stroke={toolOptions.shapeStroke}
          strokeWidth={toolOptions.shapeWidth}
          fill={toolOptions.shapeFill !== 'transparent' ? toolOptions.shapeFill : 'none'}
          fillOpacity={0.35}
        />
      );
    }
    if (toolOptions.shapeKind === 'ellipse') {
      return (
        <ellipse
          cx={x + w / 2}
          cy={y + h / 2}
          rx={w / 2}
          ry={h / 2}
          stroke={toolOptions.shapeStroke}
          strokeWidth={toolOptions.shapeWidth}
          fill={toolOptions.shapeFill !== 'transparent' ? toolOptions.shapeFill : 'none'}
          fillOpacity={0.35}
        />
      );
    }
    return (
      <line
        x1={start.x}
        y1={start.y}
        x2={end.x}
        y2={end.y}
        stroke={toolOptions.shapeStroke}
        strokeWidth={toolOptions.shapeWidth}
        strokeLinecap="round"
      />
    );
  }
  return null;
}
