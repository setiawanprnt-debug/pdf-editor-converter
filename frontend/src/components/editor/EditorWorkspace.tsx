import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  AnnotationItem,
  CropRect,
  EditorDocumentState,
  EditorTool,
  ImageAnnotation,
  PdfFileRecord,
  WatermarkConfig,
} from '../../types/pdf';
import { removeTextRegionsFromPdf, TextRemovalRect } from '../../utils/api';
import { triggerBlobDownload, uid } from '../../utils/format';
import { exportEditedPdf } from '../../utils/pdfExport';
import { loadPdfDocument } from '../../utils/pdfLoader';
import { EditorToolbar, ToolOptions } from './EditorToolbar';
import { PdfPageCanvas } from './PdfPageCanvas';

interface EditorWorkspaceProps {
  pdfFile: PdfFileRecord;
  onReplacePdf: () => void;
}

const INITIAL_WATERMARK: WatermarkConfig = {
  enabled: false,
  text: 'CONFIDENTIAL',
  color: '#64748b',
  opacity: 0.25,
  fontSize: 48,
  rotation: 45,
  scope: 'all',
  pageIndex: 0,
};

const INITIAL_STATE: EditorDocumentState = {
  annotations: [],
  watermark: INITIAL_WATERMARK,
  cropsByPage: {},
  rotationsByPage: {},
};

const INITIAL_OPTIONS: ToolOptions = {
  textColor: '#111827',
  fontSize: 14,
  fontFamily: 'Helvetica',
  bold: false,
  italic: false,
  drawColor: '#0b66ff',
  drawWidth: 3,
  highlightColor: '#fde047',
  highlightWidth: 16,
  shapeKind: 'rect',
  shapeStroke: '#dc2626',
  shapeFill: 'transparent',
  shapeWidth: 2,
};

export function EditorWorkspace({
  pdfFile,
  onReplacePdf,
}: EditorWorkspaceProps) {
  const [pdfProxy, setPdfProxy] = useState<PDFDocumentProxy | null>(null);
  const [cleanPdf, setCleanPdf] = useState<{
    key: string;
    bytes: Uint8Array;
    proxy: PDFDocumentProxy;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [toolOptions, setToolOptions] = useState<ToolOptions>(INITIAL_OPTIONS);

  const [history, setHistory] = useState<{
    past: EditorDocumentState[];
    present: EditorDocumentState;
    future: EditorDocumentState[];
  }>({
    past: [],
    present: INITIAL_STATE,
    future: [],
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [zoom, setZoom] = useState(1.1);
  const [isExporting, setIsExporting] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    let loadedDoc: PDFDocumentProxy | null = null;
    setPdfProxy(null);
    setCleanPdf((prev) => {
      prev?.proxy.destroy();
      return null;
    });
    setLoadError(null);
    setHistory({ past: [], present: INITIAL_STATE, future: [] });
    setSelectedId(null);
    setCurrentPage(0);

    loadPdfDocument(pdfFile.bytes)
      .then((doc) => {
        if (!active) {
          doc.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfProxy(doc);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Failed to load PDF.');
      });

    return () => {
      active = false;
      loadedDoc?.destroy();
    };
  }, [pdfFile]);

  // Compute active text-removal regions (only changes when editText items are added/removed/toggled)
  const removalRects = useMemo<TextRemovalRect[]>(() => {
    const rects: TextRemovalRect[] = [];
    for (const a of history.present.annotations) {
      if (a.kind === 'editText' && a.originalRect && a.coverOriginal !== false) {
        rects.push({
          pageIndex: a.pageIndex,
          x: a.originalRect.x,
          y: a.originalRect.y,
          width: a.originalRect.width,
          height: a.originalRect.height,
        });
      }
    }
    return rects;
  }, [history.present.annotations]);

  const removalKey = useMemo(() => JSON.stringify(removalRects), [removalRects]);

  useEffect(() => {
    if (removalRects.length === 0) {
      setCleanPdf((prev) => {
        prev?.proxy.destroy();
        return null;
      });
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const cleanedBytes = await removeTextRegionsFromPdf(
          pdfFile.bytes,
          pdfFile.name,
          removalRects
        );
        if (cancelled) return;
        const cleanedProxy = await loadPdfDocument(cleanedBytes);
        if (cancelled) {
          cleanedProxy.destroy();
          return;
        }
        setCleanPdf((prev) => {
          prev?.proxy.destroy();
          return { key: removalKey, bytes: cleanedBytes, proxy: cleanedProxy };
        });
      } catch (err) {
        console.error('[EditorWorkspace] Transparent text removal failed, falling back to mask:', err);
        if (!cancelled) {
          setCleanPdf((prev) => {
            prev?.proxy.destroy();
            return null;
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfFile.bytes, pdfFile.name, removalKey, removalRects]);

  const commitState = useCallback(
    (updater: (prev: EditorDocumentState) => EditorDocumentState, recordHistory = true) => {
      setHistory((prev) => {
        const nextPresent = updater(prev.present);
        if (!recordHistory) {
          return { ...prev, present: nextPresent };
        }
        return {
          past: [...prev.past.slice(-39), prev.present],
          present: nextPresent,
          future: [],
        };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future],
      };
    });
    setSelectedId(null);
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
    setSelectedId(null);
  }, []);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId) return;
    commitState((prev) => ({
      ...prev,
      annotations: prev.annotations.filter((a) => a.id !== selectedId),
    }));
    setSelectedId(null);
  }, [selectedId, commitState]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (
        selectedId &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        commitState((prev) => ({
          ...prev,
          annotations: prev.annotations.map((a) => {
            if (a.id !== selectedId) return a;
            if (a.kind === 'draw' || a.kind === 'highlight') {
              return {
                ...a,
                points: a.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
              };
            }
            if (a.kind === 'shape' && (a.shape === 'line' || a.shape === 'arrow')) {
              return {
                ...a,
                x: a.x + dx,
                y: a.y + dy,
                x1: (a.x1 ?? a.x) + dx,
                y1: (a.y1 ?? a.y) + dy,
                x2: (a.x2 ?? a.x + a.width) + dx,
                y2: (a.y2 ?? a.y + a.height) + dy,
              };
            }
            if ('x' in a && 'y' in a) {
              return { ...a, x: a.x + dx, y: a.y + dy };
            }
            return a;
          }),
        }), false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleDeleteSelected, selectedId, commitState]);

  const handleAddAnnotation = useCallback(
    (item: AnnotationItem) => {
      commitState((prev) => ({
        ...prev,
        annotations: [...prev.annotations, item],
      }));
    },
    [commitState]
  );

  const handleUpdateAnnotation = useCallback(
    (id: string, patch: Partial<AnnotationItem>, recordHistory = true) => {
      commitState(
        (prev) => ({
          ...prev,
          annotations: prev.annotations.map((a) =>
            a.id === id ? ({ ...a, ...patch } as AnnotationItem) : a
          ),
        }),
        recordHistory
      );
    },
    [commitState]
  );

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mimeType: 'image/png' | 'image/jpeg' =
      file.type === 'image/png' ? 'image/png' : 'image/jpeg';

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxW = 220;
        const ratio = img.width > 0 ? img.height / img.width : 1;
        const width = Math.min(maxW, Math.max(80, img.width));
        const height = width * ratio;
        const item: ImageAnnotation = {
          id: uid('img'),
          pageIndex: currentPage,
          kind: 'image',
          x: 72,
          y: 72,
          width,
          height,
          dataUrl,
          mimeType,
        };
        handleAddAnnotation(item);
        setSelectedId(item.id);
        setActiveTool('select');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleDownload = async () => {
    if (!pdfProxy) return;
    setIsExporting(true);
    try {
      let baseBytes = pdfFile.bytes;
      let baseProxy = pdfProxy;
      let skipOriginalMask = false;

      if (removalRects.length > 0) {
        if (cleanPdf && cleanPdf.key === removalKey) {
          baseBytes = cleanPdf.bytes;
          baseProxy = cleanPdf.proxy;
          skipOriginalMask = true;
        } else {
          try {
            const cleaned = await removeTextRegionsFromPdf(
              pdfFile.bytes,
              pdfFile.name,
              removalRects
            );
            baseBytes = cleaned;
            skipOriginalMask = true;
          } catch {
            // Fall back to tight white mask inside exportEditedPdf
          }
        }
      }

      const bytes = await exportEditedPdf(baseBytes, baseProxy, history.present, {
        skipOriginalMask,
      });
      const outName = pdfFile.name.replace(/\.pdf$/i, '') + '_edited.pdf';
      const copy = new Uint8Array(bytes);
      triggerBlobDownload(new Blob([copy], { type: 'application/pdf' }), outName);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to export edited PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const selectedAnnotation =
    history.present.annotations.find((a) => a.id === selectedId) || null;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={handleImageUpload}
      />

      <EditorToolbar
        fileName={pdfFile.name}
        fileSize={pdfFile.size}
        pageCount={pdfFile.pageCount}
        currentPage={currentPage}
        zoom={zoom}
        activeTool={activeTool}
        toolOptions={toolOptions}
        selectedAnnotation={selectedAnnotation}
        watermark={history.present.watermark}
        hasCropOnCurrentPage={Boolean(history.present.cropsByPage[currentPage])}
        currentPageRotation={history.present.rotationsByPage[currentPage] ?? 0}
        hasAnyRotation={Object.values(history.present.rotationsByPage).some((deg) => deg !== 0)}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        isExporting={isExporting}
        onSelectTool={(tool) => {
          setActiveTool(tool);
          if (tool !== 'select') setSelectedId(null);
        }}
        onChangeToolOptions={(patch) => setToolOptions((prev) => ({ ...prev, ...patch }))}
        onUpdateSelectedAnnotation={(patch) => {
          if (selectedId) handleUpdateAnnotation(selectedId, patch, true);
        }}
        onDeleteSelected={handleDeleteSelected}
        onUpdateWatermark={(patch) =>
          commitState((prev) => ({
            ...prev,
            watermark: { ...prev.watermark, ...patch },
          }))
        }
        onClearCurrentCrop={() =>
          commitState((prev) => {
            const next = { ...prev.cropsByPage };
            delete next[currentPage];
            return { ...prev, cropsByPage: next };
          })
        }
        onApplyCropAllPages={() =>
          commitState((prev) => {
            const src = prev.cropsByPage[currentPage];
            if (!src) return prev;
            const all: Record<number, CropRect> = {};
            for (let i = 0; i < pdfFile.pageCount; i++) {
              all[i] = { ...src };
            }
            return { ...prev, cropsByPage: all };
          })
        }
        onRotateCurrentPage={(delta) =>
          commitState((prev) => {
            const cur = prev.rotationsByPage[currentPage] ?? 0;
            const nextDeg = ((cur + delta) % 360 + 360) % 360;
            const next = { ...prev.rotationsByPage };
            if (nextDeg === 0) delete next[currentPage];
            else next[currentPage] = nextDeg;
            return { ...prev, rotationsByPage: next };
          })
        }
        onApplyRotationAllPages={() =>
          commitState((prev) => {
            const deg = prev.rotationsByPage[currentPage] ?? 0;
            const all: Record<number, number> = {};
            if (deg !== 0) {
              for (let i = 0; i < pdfFile.pageCount; i++) {
                all[i] = deg;
              }
            }
            return { ...prev, rotationsByPage: all };
          })
        }
        onResetCurrentRotation={() =>
          commitState((prev) => {
            const next = { ...prev.rotationsByPage };
            delete next[currentPage];
            return { ...prev, rotationsByPage: next };
          })
        }
        onResetAllRotations={() =>
          commitState((prev) => ({ ...prev, rotationsByPage: {} }))
        }
        onUndo={handleUndo}
        onRedo={handleRedo}
        onZoomChange={setZoom}
        onUploadNew={onReplacePdf}
        onInsertImageClick={() => {
          setActiveTool('image');
          imageInputRef.current?.click();
        }}
        onDownload={handleDownload}
      />

      {/* Scrollable PDF Canvas Workspace */}
      <div
        ref={scrollContainerRef}
        onPointerDown={(e) => {
          if (activeTool !== 'hand' || !scrollContainerRef.current) return;
          panStateRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            scrollLeft: scrollContainerRef.current.scrollLeft,
            scrollTop: scrollContainerRef.current.scrollTop,
          };
        }}
        onPointerMove={(e) => {
          if (!panStateRef.current?.active || !scrollContainerRef.current) return;
          const dx = e.clientX - panStateRef.current.startX;
          const dy = e.clientY - panStateRef.current.startY;
          scrollContainerRef.current.scrollLeft = panStateRef.current.scrollLeft - dx;
          scrollContainerRef.current.scrollTop = panStateRef.current.scrollTop - dy;
        }}
        onPointerUp={() => {
          panStateRef.current = null;
        }}
        className="flex-1 overflow-auto bg-[#e6ebf1] p-6"
      >
        {loadError && (
          <div className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {loadError}
          </div>
        )}

        {!pdfProxy && !loadError && (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Rendering PDF pages...
          </div>
        )}

        {pdfProxy && (
          <div className="mx-auto flex flex-col items-center gap-6 pb-12">
            {Array.from({ length: pdfFile.pageCount }, (_, idx) => (
              <PdfPageCanvas
                key={idx}
                pdfProxy={cleanPdf ? cleanPdf.proxy : pdfProxy}
                pageIndex={idx}
                zoom={zoom}
                rotationDelta={history.present.rotationsByPage[idx] ?? 0}
                activeTool={activeTool}
                toolOptions={toolOptions}
                annotations={history.present.annotations.filter((a) => a.pageIndex === idx)}
                selectedId={selectedId}
                watermark={history.present.watermark}
                cropRect={history.present.cropsByPage[idx]}
                originalTextRemoved={Boolean(cleanPdf && cleanPdf.key === removalKey)}
                onSelectAnnotation={setSelectedId}
                onAddAnnotation={handleAddAnnotation}
                onUpdateAnnotation={handleUpdateAnnotation}
                onSetCropRect={(pIdx, rect) =>
                  commitState((prev) => ({
                    ...prev,
                    cropsByPage: { ...prev.cropsByPage, [pIdx]: rect },
                  }))
                }
                onPageVisible={setCurrentPage}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
