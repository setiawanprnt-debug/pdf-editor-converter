import {
  ArrowRight,
  Bold,
  Circle,
  Crop,
  Download,
  EyeOff,
  FolderOpen,
  Hand,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Minus,
  MousePointer2,
  PenLine,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Square,
  Stamp,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import {
  AnnotationItem,
  EditorTool,
  PdfFontFamily,
  ShapeKind,
  WatermarkConfig,
} from '../../types/pdf';
import { formatBytes } from '../../utils/format';

export interface ToolOptions {
  textColor: string;
  fontSize: number;
  fontFamily: PdfFontFamily;
  bold: boolean;
  italic: boolean;
  drawColor: string;
  drawWidth: number;
  highlightColor: string;
  highlightWidth: number;
  shapeKind: ShapeKind;
  shapeStroke: string;
  shapeFill: string;
  shapeWidth: number;
}

interface EditorToolbarProps {
  fileName: string;
  fileSize: number;
  pageCount: number;
  currentPage: number;
  zoom: number;
  activeTool: EditorTool;
  toolOptions: ToolOptions;
  selectedAnnotation: AnnotationItem | null;
  watermark: WatermarkConfig;
  hasCropOnCurrentPage: boolean;
  currentPageRotation: number;
  hasAnyRotation: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isExporting: boolean;
  onSelectTool: (tool: EditorTool) => void;
  onChangeToolOptions: (patch: Partial<ToolOptions>) => void;
  onUpdateSelectedAnnotation: (patch: Partial<AnnotationItem>) => void;
  onDeleteSelected: () => void;
  onUpdateWatermark: (patch: Partial<WatermarkConfig>) => void;
  onClearCurrentCrop: () => void;
  onApplyCropAllPages: () => void;
  onRotateCurrentPage: (delta: number) => void;
  onApplyRotationAllPages: () => void;
  onResetCurrentRotation: () => void;
  onResetAllRotations: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomChange: (nextZoom: number) => void;
  onUploadNew: () => void;
  onInsertImageClick: () => void;
  onDownload: () => void;
}

const COLOR_SWATCHES = ['#111827', '#0b66ff', '#dc2626', '#16a34a', '#f59e0b', '#7c3aed', '#ffffff'];
const HIGHLIGHT_SWATCHES = ['#fde047', '#86efac', '#7dd3fc', '#f9a8d4', '#fdba74'];

export function EditorToolbar({
  fileName,
  fileSize,
  pageCount,
  currentPage,
  zoom,
  activeTool,
  toolOptions,
  selectedAnnotation,
  watermark,
  hasCropOnCurrentPage,
  currentPageRotation,
  hasAnyRotation,
  canUndo,
  canRedo,
  isExporting,
  onSelectTool,
  onChangeToolOptions,
  onUpdateSelectedAnnotation,
  onDeleteSelected,
  onUpdateWatermark,
  onClearCurrentCrop,
  onApplyCropAllPages,
  onRotateCurrentPage,
  onApplyRotationAllPages,
  onResetCurrentRotation,
  onResetAllRotations,
  onUndo,
  onRedo,
  onZoomChange,
  onUploadNew,
  onInsertImageClick,
  onDownload,
}: EditorToolbarProps) {
  const toolButton = (
    tool: EditorTool,
    label: string,
    Icon: typeof Type,
    onClickOverride?: () => void
  ) => {
    const active = activeTool === tool;
    return (
      <button
        key={tool}
        type="button"
        onClick={() => (onClickOverride ? onClickOverride() : onSelectTool(tool))}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
          active
            ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300'
            : 'text-slate-700 hover:bg-slate-100'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span>{label}</span>
      </button>
    );
  };

  const activeTextTarget =
    selectedAnnotation && (selectedAnnotation.kind === 'text' || selectedAnnotation.kind === 'editText')
      ? selectedAnnotation
      : null;

  const showTextBar =
    activeTool === 'addText' || activeTool === 'editText' || activeTextTarget !== null;
  const showDrawBar = activeTool === 'draw';
  const showHighlightBar = activeTool === 'highlight';
  const showShapeBar = activeTool === 'shape';
  const showWatermarkBar = activeTool === 'watermark';
  const showCropBar = activeTool === 'crop';
  const showRotateBar = activeTool === 'rotate';
  const showRedactBar = activeTool === 'redact';

  return (
    <header className="z-20 shrink-0 border-b border-sky-200 bg-white shadow-xs">
      {/* Top Bar — Soft Blue */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/80 bg-[#dbeafe] px-6 py-3">
        <div className="flex items-center gap-3">
          <h1 className="text-base font-bold text-slate-900">PDF Editor</h1>
          <span className="rounded-lg bg-white/80 px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-sky-200/80">
            {fileName} · {pageCount} page{pageCount === 1 ? '' : 's'} ·{' '}
            {formatBytes(fileSize)}
          </span>
        </div>

        <button
          type="button"
          onClick={onUploadNew}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white/85 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-white"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Upload Different PDF
        </button>
      </div>

      {/* Main Editor Tools Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            title="Select & Move"
            onClick={() => onSelectTool('select')}
            className={`rounded-lg p-1.5 transition ${
              activeTool === 'select'
                ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <MousePointer2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Hand (Pan)"
            onClick={() => onSelectTool('hand')}
            className={`rounded-lg p-1.5 transition ${
              activeTool === 'hand'
                ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Hand className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-slate-200" />

          {toolButton('editText', 'Edit Text', Type)}
          {toolButton('addText', 'Add Text', PenLine)}
          {toolButton('draw', 'Draw', PenTool)}
          {toolButton('highlight', 'Highlight', Highlighter)}
          {toolButton('shape', 'Shape', Square)}
          {toolButton('redact', 'Redact', EyeOff)}
          {toolButton('image', 'Image', ImageIcon, onInsertImageClick)}
          {toolButton('watermark', 'Watermark', Stamp)}
          {toolButton('crop', 'Crop', Crop)}
          {toolButton('rotate', 'Rotate', RotateCw)}
        </div>

        {/* Right Controls: Undo / Redo / Zoom / Page */}
        <div className="flex items-center gap-1.5 text-xs text-slate-600">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Y)"
            className="rounded-lg p-1.5 hover:bg-slate-100 disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-slate-200" />

          <button
            type="button"
            onClick={() => onZoomChange(Math.max(0.5, Math.round((zoom - 0.15) * 100) / 100))}
            className="rounded-lg p-1.5 hover:bg-slate-100"
            title="Zoom out"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-12 text-center font-medium tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(2.5, Math.round((zoom + 0.15) * 100) / 100))}
            className="rounded-lg p-1.5 hover:bg-slate-100"
            title="Zoom in"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-5 w-px bg-slate-200" />

          <span className="rounded-md bg-slate-100 px-2 py-1 font-medium tabular-nums">
            Page {currentPage + 1} / {pageCount}
          </span>

          <div className="mx-1 h-5 w-px bg-slate-200" />

          <button
            type="button"
            disabled={isExporting}
            onClick={onDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0b66ff] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0954d6] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {isExporting ? 'Exporting...' : 'Download'}
          </button>
        </div>
      </div>

      {/* Contextual Sub-Toolbar */}
      {(showTextBar ||
        showDrawBar ||
        showHighlightBar ||
        showShapeBar ||
        showWatermarkBar ||
        showCropBar ||
        showRotateBar ||
        showRedactBar ||
        selectedAnnotation) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/90 px-4 py-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {showTextBar && (
              <>
                <span className="font-semibold text-slate-600">
                  {activeTool === 'editText' && !activeTextTarget
                    ? 'Click any existing text on the PDF to edit it'
                    : activeTool === 'addText' && !activeTextTarget
                    ? 'Click anywhere on the page to add text'
                    : 'Text Style:'}
                </span>

                <select
                  value={activeTextTarget ? activeTextTarget.fontFamily : toolOptions.fontFamily}
                  onChange={(e) => {
                    const fontFamily = e.target.value as PdfFontFamily;
                    onChangeToolOptions({ fontFamily });
                    if (activeTextTarget) onUpdateSelectedAnnotation({ fontFamily });
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="Helvetica">Helvetica (Sans)</option>
                  <option value="TimesRoman">Times New Roman</option>
                  <option value="Courier">Courier (Mono)</option>
                </select>

                <label className="flex items-center gap-1.5">
                  <span className="text-slate-500">Size</span>
                  <input
                    type="number"
                    min={8}
                    max={72}
                    value={Math.round(
                      activeTextTarget ? activeTextTarget.fontSize : toolOptions.fontSize
                    )}
                    onChange={(e) => {
                      const fontSize = Math.max(8, Math.min(72, Number(e.target.value) || 14));
                      onChangeToolOptions({ fontSize });
                      if (activeTextTarget) onUpdateSelectedAnnotation({ fontSize });
                    }}
                    className="w-14 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    const next = !(activeTextTarget ? activeTextTarget.bold : toolOptions.bold);
                    onChangeToolOptions({ bold: next });
                    if (activeTextTarget) onUpdateSelectedAnnotation({ bold: next });
                  }}
                  className={`rounded-md p-1.5 border ${
                    (activeTextTarget ? activeTextTarget.bold : toolOptions.bold)
                      ? 'border-blue-400 bg-blue-100 text-blue-700'
                      : 'border-slate-300 bg-white text-slate-600'
                  }`}
                  title="Bold"
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !(activeTextTarget ? activeTextTarget.italic : toolOptions.italic);
                    onChangeToolOptions({ italic: next });
                    if (activeTextTarget) onUpdateSelectedAnnotation({ italic: next });
                  }}
                  className={`rounded-md p-1.5 border ${
                    (activeTextTarget ? activeTextTarget.italic : toolOptions.italic)
                      ? 'border-blue-400 bg-blue-100 text-blue-700'
                      : 'border-slate-300 bg-white text-slate-600'
                  }`}
                  title="Italic"
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>

                <div className="flex items-center gap-1">
                  {COLOR_SWATCHES.filter((c) => c !== '#ffffff').map((color) => {
                    const current = activeTextTarget
                      ? activeTextTarget.color
                      : toolOptions.textColor;
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => {
                          onChangeToolOptions({ textColor: color });
                          if (activeTextTarget) onUpdateSelectedAnnotation({ color });
                        }}
                        className={`h-5 w-5 rounded-full border ${
                          current === color
                            ? 'ring-2 ring-blue-500 ring-offset-1 border-white'
                            : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    );
                  })}
                </div>

                {activeTextTarget && (
                  <>
                    <div className="h-4 w-px bg-slate-300" />
                    <label className="inline-flex items-center gap-1.5 text-slate-600">
                      <span>Box BG</span>
                      <select
                        value={
                          activeTextTarget.bgColor && activeTextTarget.bgColor !== 'transparent'
                            ? activeTextTarget.bgColor
                            : 'transparent'
                        }
                        onChange={(e) =>
                          onUpdateSelectedAnnotation({ bgColor: e.target.value })
                        }
                        className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs"
                      >
                        <option value="transparent">Transparent</option>
                        <option value="#ffffff">White</option>
                      </select>
                    </label>
                    {activeTextTarget.kind === 'editText' && (
                      <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeTextTarget.coverOriginal !== false}
                          onChange={(e) =>
                            onUpdateSelectedAnnotation({ coverOriginal: e.target.checked })
                          }
                        />
                        <span>Remove original</span>
                      </label>
                    )}
                  </>
                )}
              </>
            )}

            {showDrawBar && (
              <>
                <span className="font-semibold text-slate-600">Pen Color:</span>
                <div className="flex items-center gap-1">
                  {COLOR_SWATCHES.filter((c) => c !== '#ffffff').map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => onChangeToolOptions({ drawColor: color })}
                      className={`h-5 w-5 rounded-full border ${
                        toolOptions.drawColor === color
                          ? 'ring-2 ring-blue-500 ring-offset-1 border-white'
                          : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
                <label className="flex items-center gap-1.5">
                  <span className="text-slate-500">Width ({toolOptions.drawWidth}px)</span>
                  <input
                    type="range"
                    min={1}
                    max={14}
                    value={toolOptions.drawWidth}
                    onChange={(e) => onChangeToolOptions({ drawWidth: Number(e.target.value) })}
                  />
                </label>
              </>
            )}

            {showHighlightBar && (
              <>
                <span className="font-semibold text-slate-600">Highlighter:</span>
                <div className="flex items-center gap-1">
                  {HIGHLIGHT_SWATCHES.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => onChangeToolOptions({ highlightColor: color })}
                      className={`h-5 w-5 rounded-full border ${
                        toolOptions.highlightColor === color
                          ? 'ring-2 ring-blue-500 ring-offset-1 border-white'
                          : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
                <label className="flex items-center gap-1.5">
                  <span className="text-slate-500">Size ({toolOptions.highlightWidth}px)</span>
                  <input
                    type="range"
                    min={8}
                    max={36}
                    value={toolOptions.highlightWidth}
                    onChange={(e) =>
                      onChangeToolOptions({ highlightWidth: Number(e.target.value) })
                    }
                  />
                </label>
              </>
            )}

            {showShapeBar && (
              <>
                <span className="font-semibold text-slate-600">Shape:</span>
                {(
                  [
                    { id: 'rect', label: 'Rect', Icon: Square },
                    { id: 'ellipse', label: 'Circle', Icon: Circle },
                    { id: 'line', label: 'Line', Icon: Minus },
                    { id: 'arrow', label: 'Arrow', Icon: ArrowRight },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeToolOptions({ shapeKind: id })}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 ${
                      toolOptions.shapeKind === id
                        ? 'border-blue-400 bg-blue-100 text-blue-700'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}

                <span className="text-slate-500">Stroke:</span>
                <div className="flex items-center gap-1">
                  {COLOR_SWATCHES.filter((c) => c !== '#ffffff').map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => onChangeToolOptions({ shapeStroke: color })}
                      className={`h-4 w-4 rounded-full border ${
                        toolOptions.shapeStroke === color
                          ? 'ring-2 ring-blue-500 ring-offset-1 border-white'
                          : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>

                <label className="flex items-center gap-1.5">
                  <span className="text-slate-500">Fill:</span>
                  <select
                    value={toolOptions.shapeFill}
                    onChange={(e) => onChangeToolOptions({ shapeFill: e.target.value })}
                    className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs"
                  >
                    <option value="transparent">None</option>
                    <option value="#0b66ff">Blue</option>
                    <option value="#fde047">Yellow</option>
                    <option value="#fecaca">Red</option>
                    <option value="#bbf7d0">Green</option>
                  </select>
                </label>
              </>
            )}

            {showRedactBar && (
              <span className="text-slate-600">
                Drag across sensitive text or images to cover them permanently with a black redaction box.
              </span>
            )}

            {showWatermarkBar && (
              <>
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={watermark.enabled}
                    onChange={(e) => onUpdateWatermark({ enabled: e.target.checked })}
                  />
                  Enable Watermark
                </label>

                <input
                  type="text"
                  value={watermark.text}
                  onChange={(e) =>
                    onUpdateWatermark({ text: e.target.value, enabled: true })
                  }
                  placeholder="CONFIDENTIAL"
                  className="w-36 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                />

                <label className="flex items-center gap-1">
                  <span className="text-slate-500">Opacity</span>
                  <input
                    type="range"
                    min={0.1}
                    max={0.7}
                    step={0.05}
                    value={watermark.opacity}
                    onChange={(e) =>
                      onUpdateWatermark({ opacity: Number(e.target.value), enabled: true })
                    }
                  />
                </label>

                <select
                  value={watermark.rotation}
                  onChange={(e) =>
                    onUpdateWatermark({ rotation: Number(e.target.value), enabled: true })
                  }
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value={-45}>Diagonal (-45°)</option>
                  <option value={0}>Horizontal (0°)</option>
                  <option value={45}>Diagonal (+45°)</option>
                </select>

                <select
                  value={watermark.scope}
                  onChange={(e) =>
                    onUpdateWatermark({
                      scope: e.target.value as 'all' | 'current',
                      pageIndex: currentPage,
                      enabled: true,
                    })
                  }
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="all">All Pages</option>
                  <option value="current">Current Page Only</option>
                </select>
              </>
            )}

            {showCropBar && (
              <>
                <span className="text-slate-600">
                  Drag on any page to set its crop area.
                </span>
                {hasCropOnCurrentPage && (
                  <>
                    <button
                      type="button"
                      onClick={onApplyCropAllPages}
                      className="rounded-md border border-blue-300 bg-blue-50 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-100"
                    >
                      Apply to All Pages
                    </button>
                    <button
                      type="button"
                      onClick={onClearCurrentCrop}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Reset Page Crop
                    </button>
                  </>
                )}
              </>
            )}

            {showRotateBar && (
              <>
                <span className="font-semibold text-slate-600">
                  Page {currentPage + 1}: {currentPageRotation}°
                </span>
                <button
                  type="button"
                  onClick={() => onRotateCurrentPage(-90)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Rotate Left (-90°)
                </button>
                <button
                  type="button"
                  onClick={() => onRotateCurrentPage(90)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Rotate Right (+90°)
                </button>
                <button
                  type="button"
                  onClick={() => onRotateCurrentPage(180)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                >
                  Rotate 180°
                </button>
                <button
                  type="button"
                  onClick={onApplyRotationAllPages}
                  className="rounded-md border border-blue-300 bg-blue-50 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-100"
                >
                  Apply to All Pages
                </button>
                {currentPageRotation !== 0 && (
                  <button
                    type="button"
                    onClick={onResetCurrentRotation}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Reset Page
                  </button>
                )}
                {hasAnyRotation && (
                  <button
                    type="button"
                    onClick={onResetAllRotations}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Reset All
                  </button>
                )}
              </>
            )}
          </div>

          {selectedAnnotation && (
            <button
              type="button"
              onClick={onDeleteSelected}
              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 font-medium text-red-600 transition hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected
            </button>
          )}
        </div>
      )}
    </header>
  );
}
