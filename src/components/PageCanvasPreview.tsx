import React from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Eye,
  Maximize2,
  Minimize2,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BookPage, BookProjectState, UploadedImageAsset } from '../types/book.ts';
import {
  computeImagePlacementPt,
  computePageNumberText,
  formatMeasurement,
  getEffectiveMarginsPt,
  getOrientedPageDimensionsPt,
  getRotatedDimensions,
  toPoints,
} from '../utils/dimensions.ts';

export type PreviewMode = 'single' | 'spread' | 'compare';

interface PageCanvasPreviewProps {
  project: BookProjectState;
  assetsById: Record<string, UploadedImageAsset>;
  activePageIndex: number;
  comparePageIndex: number;
  onSelectPageIndex: (idx: number) => void;
  onChangeCompareIndex: (idx: number) => void;
  previewMode: PreviewMode;
  onChangePreviewMode: (mode: PreviewMode) => void;
  zoom: number;
  onChangeZoom: (z: number) => void;
  showGuides: boolean;
  onToggleGuides: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onDownloadPagePng: (pageIndex: number) => void;
  onOpenUpload: () => void;
}

interface SinglePageSheetProps {
  project: BookProjectState;
  page: BookPage;
  pageIndex: number;
  assetsById: Record<string, UploadedImageAsset>;
  scalePxPerPt: number;
  showGuides: boolean;
  isActive: boolean;
  onClick?: () => void;
}

const SinglePageSheet: React.FC<SinglePageSheetProps> = ({
  project,
  page,
  pageIndex,
  assetsById,
  scalePxPerPt,
  showGuides,
  isActive,
  onClick,
}) => {
  const dims = getOrientedPageDimensionsPt(project.paper, page.orientationOverride);
  const bleedPt =
    project.bleed.mode === 'digital' && project.exportSettings.preset !== 'print_ready'
      ? 0
      : toPoints(project.bleed.bleedMm, 'mm');
  const safeAreaPt = toPoints(project.bleed.safeAreaMm, 'mm');
  const marginsPt = getEffectiveMarginsPt(project.margins, page.marginsOverride, project.bleed.gutterMm, pageIndex);

  const totalW = (dims.widthPt + bleedPt * 2) * scalePxPerPt;
  const totalH = (dims.heightPt + bleedPt * 2) * scalePxPerPt;
  const trimOffsetPx = bleedPt * scalePxPerPt;
  const trimW = dims.widthPt * scalePxPerPt;
  const trimH = dims.heightPt * scalePxPerPt;

  const asset = page.imageId ? assetsById[page.imageId] : undefined;
  const bg = page.backgroundOverride || project.background;
  const bgAsset = bg.mode === 'custom_image' && bg.imageId ? assetsById[bg.imageId] : undefined;

  let placement = null;
  let effectiveDpi: number | null = null;

  if (asset && page.role !== 'blank') {
    const rot = getRotatedDimensions(asset.widthPx, asset.heightPx, page.rotation);
    placement = computeImagePlacementPt({
      pageWidthPt: dims.widthPt,
      pageHeightPt: dims.heightPt,
      bleedPt,
      marginsPt,
      safeAreaPt,
      fitMode: page.fitModeOverride || project.fitMode,
      imgWidthPx: rot.widthPx,
      imgHeightPx: rot.heightPx,
      dpi: project.quality.dpi,
      customTransform: page.customTransform,
    });
    const placedInW = placement.widthPt / 72;
    const placedInH = placement.heightPt / 72;
    effectiveDpi = Math.round(Math.min(rot.widthPx / Math.max(0.01, placedInW), rot.heightPx / Math.max(0.01, placedInH)));
  }

  const pageNumText = computePageNumberText(project, pageIndex);

  const bgStyle: React.CSSProperties =
    bg.mode === 'black'
      ? { backgroundColor: '#000000' }
      : bg.mode === 'custom_color'
        ? { backgroundColor: bg.color || '#FFFFFF' }
        : bg.mode === 'transparent'
          ? {}
          : { backgroundColor: '#FFFFFF' };

  const showMarks = project.bleed.cropMarks || project.bleed.registrationMarks;

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        onClick={onClick}
        style={{
          width: `${totalW}px`,
          height: `${totalH}px`,
          ...bgStyle,
        }}
        className={`relative shrink-0 shadow-[0_10px_30px_rgba(15,23,42,0.12)] transition-shadow ${
          bg.mode === 'transparent' ? 'bg-transparency-grid' : ''
        } ${isActive ? 'ring-2 ring-[#1D4ED8] ring-offset-2 ring-offset-[#F6F6F4]' : 'ring-1 ring-slate-300'} ${
          onClick ? 'cursor-pointer' : ''
        }`}
      >
        {/* Custom Background Image */}
        {bgAsset && (
          <img
            src={bgAsset.previewUrl}
            alt="Page background"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
        )}

        {/* Placed Image Layer */}
        <div
          style={{
            left: `${trimOffsetPx}px`,
            top: `${trimOffsetPx}px`,
            width: `${trimW}px`,
            height: `${trimH}px`,
          }}
          className="absolute overflow-visible"
        >
          {asset && placement && page.role !== 'blank' && (
            <div
              style={
                placement.clipRectPt
                  ? {
                      position: 'absolute',
                      left: `${placement.clipRectPt.x * scalePxPerPt}px`,
                      top: `${placement.clipRectPt.y * scalePxPerPt}px`,
                      width: `${placement.clipRectPt.width * scalePxPerPt}px`,
                      height: `${placement.clipRectPt.height * scalePxPerPt}px`,
                      overflow: 'hidden',
                    }
                  : {
                      position: 'absolute',
                      left: `${-trimOffsetPx}px`,
                      top: `${-trimOffsetPx}px`,
                      width: `${totalW}px`,
                      height: `${totalH}px`,
                      overflow: 'hidden',
                    }
              }
            >
              {(() => {
                const containerOffsetX = placement.clipRectPt ? placement.clipRectPt.x : -bleedPt;
                const containerOffsetY = placement.clipRectPt ? placement.clipRectPt.y : -bleedPt;
                const imgLeft = (placement.xPt - containerOffsetX) * scalePxPerPt;
                const imgTop = (placement.yPt - containerOffsetY) * scalePxPerPt;
                const imgW = placement.widthPt * scalePxPerPt;
                const imgH = placement.heightPt * scalePxPerPt;

                // When rotated 90 or 270 inside an HTML box, we swap CSS width/height and transform around center
                const isOddRot = page.rotation === 90 || page.rotation === 270;
                const innerW = isOddRot ? imgH : imgW;
                const innerH = isOddRot ? imgW : imgH;

                return (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${imgLeft}px`,
                      top: `${imgTop}px`,
                      width: `${imgW}px`,
                      height: `${imgH}px`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <img
                      src={asset.previewUrl}
                      alt={page.label}
                      referrerPolicy="no-referrer"
                      style={{
                        width: `${innerW}px`,
                        height: `${innerH}px`,
                        maxWidth: 'none',
                        maxHeight: 'none',
                        transform: page.rotation !== 0 ? `rotate(${page.rotation}deg)` : undefined,
                        objectFit: 'fill',
                      }}
                      className="pointer-events-none select-none"
                    />
                  </div>
                );
              })()}
            </div>
          )}

          {/* Blank page placeholder indicator */}
          {page.role === 'blank' && showGuides && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="text-xs font-medium text-slate-400 tracking-wide">Blank Page</span>
            </div>
          )}

          {/* Optional Print Border */}
          {project.bleed.printBorder && (
            <div
              style={{
                left: `${(marginsPt.leftPt > 0 ? marginsPt.leftPt : 12) * scalePxPerPt}px`,
                top: `${(marginsPt.topPt > 0 ? marginsPt.topPt : 12) * scalePxPerPt}px`,
                right: `${(marginsPt.rightPt > 0 ? marginsPt.rightPt : 12) * scalePxPerPt}px`,
                bottom: `${(marginsPt.bottomPt > 0 ? marginsPt.bottomPt : 12) * scalePxPerPt}px`,
                borderColor: project.bleed.printBorderColor,
                borderWidth: `${Math.max(1, project.bleed.printBorderWidthPt * scalePxPerPt)}px`,
              }}
              className="absolute border pointer-events-none"
            />
          )}

          {/* Page Number Overlay */}
          {pageNumText && (
            <div
              style={{
                fontFamily:
                  project.pageNumbering.fontFamily === 'Times-Roman'
                    ? 'Georgia, serif'
                    : project.pageNumbering.fontFamily === 'Courier'
                      ? 'var(--font-mono)'
                      : 'var(--font-sans)',
                fontSize: `${Math.max(7, project.pageNumbering.fontSizePt * scalePxPerPt)}px`,
                color: project.pageNumbering.fontColor,
                left: `${24 * scalePxPerPt}px`,
                right: `${24 * scalePxPerPt}px`,
                top: project.pageNumbering.position.startsWith('top') ? `${18 * scalePxPerPt}px` : undefined,
                bottom: project.pageNumbering.position.startsWith('bottom') ? `${18 * scalePxPerPt}px` : undefined,
                textAlign: project.pageNumbering.position.includes('left')
                  ? 'left'
                  : project.pageNumbering.position.includes('right')
                    ? 'right'
                    : 'center',
              }}
              className="absolute leading-none pointer-events-none select-none tabular-nums"
            >
              {pageNumText}
            </div>
          )}

          {/* Guide Overlays: Margins & Safe Area */}
          {showGuides && (
            <>
              {/* Margin box */}
              <div
                style={{
                  left: `${marginsPt.leftPt * scalePxPerPt}px`,
                  top: `${marginsPt.topPt * scalePxPerPt}px`,
                  right: `${marginsPt.rightPt * scalePxPerPt}px`,
                  bottom: `${marginsPt.bottomPt * scalePxPerPt}px`,
                }}
                className="absolute border border-dashed border-[#1D4ED8]/55 pointer-events-none"
              />

              {/* Safe area box when in print/bleed mode */}
              {project.bleed.mode !== 'digital' && safeAreaPt > 0 && (
                <div
                  style={{
                    left: `${safeAreaPt * scalePxPerPt}px`,
                    top: `${safeAreaPt * scalePxPerPt}px`,
                    right: `${safeAreaPt * scalePxPerPt}px`,
                    bottom: `${safeAreaPt * scalePxPerPt}px`,
                  }}
                  className="absolute border border-dotted border-amber-500/75 pointer-events-none"
                />
              )}
            </>
          )}
        </div>

        {/* Trim Boundary Indicator when Bleed > 0 */}
        {showGuides && bleedPt > 0 && (
          <div
            style={{
              left: `${trimOffsetPx}px`,
              top: `${trimOffsetPx}px`,
              width: `${trimW}px`,
              height: `${trimH}px`,
            }}
            className="absolute border border-rose-500/70 pointer-events-none"
          />
        )}

        {/* Visual Crop & Registration Marks */}
        {showMarks && (
          <div className="absolute inset-0 pointer-events-none">
            {project.bleed.cropMarks && (
              <>
                <div style={{ left: `${trimOffsetPx}px`, top: '-10px', height: '8px' }} className="absolute w-px bg-slate-800" />
                <div style={{ left: `${trimOffsetPx + trimW}px`, top: '-10px', height: '8px' }} className="absolute w-px bg-slate-800" />
                <div style={{ left: `${trimOffsetPx}px`, bottom: '-10px', height: '8px' }} className="absolute w-px bg-slate-800" />
                <div style={{ left: `${trimOffsetPx + trimW}px`, bottom: '-10px', height: '8px' }} className="absolute w-px bg-slate-800" />
                <div style={{ top: `${trimOffsetPx}px`, left: '-10px', width: '8px' }} className="absolute h-px bg-slate-800" />
                <div style={{ top: `${trimOffsetPx + trimH}px`, left: '-10px', width: '8px' }} className="absolute h-px bg-slate-800" />
                <div style={{ top: `${trimOffsetPx}px`, right: '-10px', width: '8px' }} className="absolute h-px bg-slate-800" />
                <div style={{ top: `${trimOffsetPx + trimH}px`, right: '-10px', width: '8px' }} className="absolute h-px bg-slate-800" />
              </>
            )}
            {project.bleed.registrationMarks && (
              <>
                <div className="absolute left-1/2 -top-3.5 -translate-x-1/2 w-2.5 h-2.5 rounded-full border border-slate-800 flex items-center justify-center">
                  <div className="w-1.5 h-px bg-slate-800" />
                </div>
                <div className="absolute left-1/2 -bottom-3.5 -translate-x-1/2 w-2.5 h-2.5 rounded-full border border-slate-800 flex items-center justify-center">
                  <div className="w-1.5 h-px bg-slate-800" />
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Clean unboxed page caption */}
      <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
        <span className="font-medium text-slate-800">Page {pageIndex + 1}</span>
        <span aria-hidden="true">·</span>
        <span className="truncate max-w-[140px]">{page.label}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono text-[11px] text-slate-500">
          {formatMeasurement(dims.widthPt, project.paper.unit)} × {formatMeasurement(dims.heightPt, project.paper.unit)}
        </span>
        {effectiveDpi !== null && effectiveDpi < project.quality.dpi * 0.7 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
              <AlertTriangle className="w-3 h-3" />
              {effectiveDpi} DPI
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export const PageCanvasPreview: React.FC<PageCanvasPreviewProps> = ({
  project,
  assetsById,
  activePageIndex,
  comparePageIndex,
  onSelectPageIndex,
  onChangeCompareIndex,
  previewMode,
  onChangePreviewMode,
  zoom,
  onChangeZoom,
  showGuides,
  onToggleGuides,
  isFullscreen,
  onToggleFullscreen,
  onDownloadPagePng,
  onOpenUpload,
}) => {
  const pages = project.pages;
  const currentPage = pages[activePageIndex];

  if (pages.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-[#F6F6F4]">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
          <h2 className="text-xl font-semibold text-slate-900" style={{ fontFamily: 'var(--font-display)' }}>
            Your book canvas is empty
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Upload PNG, JPG, WEBP, or TIFF images—or import an entire folder—to begin arranging pages, configuring print margins, and exporting your PDF book.
          </p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-6 px-5 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            Upload Images
          </button>
        </div>
      </div>
    );
  }

  // Base scale: ~0.62 px per pt at zoom = 1.0 (A4 = 595x842pt -> ~370x522px), scaled cleanly by zoom
  const baseScale = previewMode === 'spread' || previewMode === 'compare' ? 0.44 : 0.62;
  const scalePxPerPt = baseScale * zoom;

  // Spread pairs: Cover (0) solo or Left/Right pairs
  const spreadLeftIndex = activePageIndex === 0 ? 0 : activePageIndex % 2 === 1 ? activePageIndex : activePageIndex - 1;
  const spreadRightIndex =
    activePageIndex === 0 ? (pages.length > 1 ? 1 : -1) : spreadLeftIndex + 1 < pages.length ? spreadLeftIndex + 1 : -1;

  return (
    <div
      className={`flex-1 flex flex-col min-w-0 bg-[#F6F6F4] ${
        isFullscreen ? 'fixed inset-0 z-50' : 'relative'
      }`}
    >
      {/* Top Canvas Toolbar */}
      <div className="h-12 px-4 bg-white border-b border-slate-200 flex items-center justify-between gap-4 shrink-0 overflow-x-auto">
        {/* View Modes */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => onChangePreviewMode('single')}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              previewMode === 'single' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Square className="w-3.5 h-3.5" />
            Single
          </button>
          <button
            type="button"
            onClick={() => onChangePreviewMode('spread')}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              previewMode === 'spread' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            Spread
          </button>
          <button
            type="button"
            onClick={() => onChangePreviewMode('compare')}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              previewMode === 'compare' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            Compare
          </button>
        </div>

        {/* Page Navigation */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={activePageIndex <= 0}
            onClick={() => onSelectPageIndex(Math.max(0, activePageIndex - 1))}
            className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            title="Previous Page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-700 px-1 whitespace-nowrap">
            {activePageIndex + 1} / {pages.length}
          </span>
          <button
            type="button"
            disabled={activePageIndex >= pages.length - 1}
            onClick={() => onSelectPageIndex(Math.min(pages.length - 1, activePageIndex + 1))}
            className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            title="Next Page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {previewMode === 'compare' && pages.length > 1 && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
              <span className="text-xs text-slate-500 whitespace-nowrap">vs Page</span>
              <select
                value={comparePageIndex}
                onChange={(e) => onChangeCompareIndex(Number(e.target.value))}
                className="text-xs border border-slate-200 rounded-md px-2 py-1 bg-white text-slate-800 tabular-nums"
              >
                {pages.map((p, idx) => (
                  <option key={p.id} value={idx}>
                    {idx + 1}. {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Zoom & Guide Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleGuides}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
              showGuides
                ? 'border-[#1D4ED8]/30 bg-[#1D4ED8]/8 text-[#1D4ED8]'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Guides
          </button>

          <div className="flex items-center border border-slate-200 rounded-md bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => onChangeZoom(Math.max(0.4, Number((zoom - 0.15).toFixed(2))))}
              className="p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeZoom(1)}
              className="px-2 py-1 text-xs font-mono tabular-nums text-slate-700 hover:bg-slate-50 border-x border-slate-200 cursor-pointer"
              title="Reset Zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => onChangeZoom(Math.min(2.2, Number((zoom + 0.15).toFixed(2))))}
              className="p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onDownloadPagePng(activePageIndex)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            title="Download Current Page as PNG"
          >
            <Download className="w-3.5 h-3.5" />
            Page PNG
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            title={isFullscreen ? 'Exit Full-Screen' : 'Full-Screen Preview'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Guide Legend Bar (Subtle unboxed text) */}
      {showGuides && (
        <div className="px-4 py-1.5 bg-[#F6F6F4] border-b border-slate-200/80 flex items-center justify-center gap-5 text-[11px] text-slate-500 shrink-0">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 border-t border-dashed border-[#1D4ED8]" />
            Margins
          </span>
          {project.bleed.mode !== 'digital' && (
            <>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t border-rose-500" />
                Trim Edge ({project.bleed.bleedMm} mm bleed)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t border-dotted border-amber-500" />
                Safe Area ({project.bleed.safeAreaMm} mm)
              </span>
            </>
          )}
          {project.bleed.gutterMm > 0 && <span>Gutter: {project.bleed.gutterMm} mm</span>}
        </div>
      )}

      {/* Scrollable Stage */}
      <div className="flex-1 overflow-auto p-8 flex items-center justify-center">
        {previewMode === 'single' && currentPage && (
          <SinglePageSheet
            project={project}
            page={currentPage}
            pageIndex={activePageIndex}
            assetsById={assetsById}
            scalePxPerPt={scalePxPerPt}
            showGuides={showGuides}
            isActive={true}
          />
        )}

        {previewMode === 'spread' && (
          <div className="flex items-start justify-center gap-1">
            {pages[spreadLeftIndex] && (
              <SinglePageSheet
                project={project}
                page={pages[spreadLeftIndex]}
                pageIndex={spreadLeftIndex}
                assetsById={assetsById}
                scalePxPerPt={scalePxPerPt}
                showGuides={showGuides}
                isActive={spreadLeftIndex === activePageIndex}
                onClick={() => onSelectPageIndex(spreadLeftIndex)}
              />
            )}
            {spreadRightIndex !== -1 && pages[spreadRightIndex] && (
              <SinglePageSheet
                project={project}
                page={pages[spreadRightIndex]}
                pageIndex={spreadRightIndex}
                assetsById={assetsById}
                scalePxPerPt={scalePxPerPt}
                showGuides={showGuides}
                isActive={spreadRightIndex === activePageIndex}
                onClick={() => onSelectPageIndex(spreadRightIndex)}
              />
            )}
          </div>
        )}

        {previewMode === 'compare' && (
          <div className="flex items-start justify-center gap-8">
            {currentPage && (
              <SinglePageSheet
                project={project}
                page={currentPage}
                pageIndex={activePageIndex}
                assetsById={assetsById}
                scalePxPerPt={scalePxPerPt}
                showGuides={showGuides}
                isActive={true}
              />
            )}
            {pages[comparePageIndex] && (
              <SinglePageSheet
                project={project}
                page={pages[comparePageIndex]}
                pageIndex={comparePageIndex}
                assetsById={assetsById}
                scalePxPerPt={scalePxPerPt}
                showGuides={showGuides}
                isActive={false}
                onClick={() => onSelectPageIndex(comparePageIndex)}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
