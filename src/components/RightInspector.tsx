import React, { useRef } from 'react';
import {
  Copy,
  Download,
  Image as ImageIcon,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type {
  BackgroundMode,
  BackgroundSettings,
  BookPage,
  BookProjectState,
  ImageFitMode,
  PageOrientation,
  UploadedImageAsset,
} from '../types/book.ts';
import {
  computeImagePlacementPt,
  formatBytes,
  getEffectiveMarginsPt,
  getOrientedPageDimensionsPt,
  getRotatedDimensions,
  toPoints,
} from '../utils/dimensions.ts';

interface RightInspectorProps {
  project: BookProjectState;
  assetsById: Record<string, UploadedImageAsset>;
  activePageIndex: number;
  onUpdatePage: (pageId: string, updater: (page: BookPage) => BookPage) => void;
  onUpdateProject: (updater: (prev: BookProjectState) => BookProjectState) => void;
  onRotatePage: (pageId: string, delta: 90 | 180 | 270) => void;
  onDuplicatePage: (pageId: string) => void;
  onRemovePage: (pageId: string) => void;
  onDownloadPagePng: (pageIndex: number) => void;
  onUploadBackgroundImage: (file: File, applyToPageId: string | null) => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  project,
  assetsById,
  activePageIndex,
  onUpdatePage,
  onUpdateProject,
  onRotatePage,
  onDuplicatePage,
  onRemovePage,
  onDownloadPagePng,
  onUploadBackgroundImage,
}) => {
  const bgFileRef = useRef<HTMLInputElement>(null);
  const page = project.pages[activePageIndex];

  if (!page) {
    return (
      <aside className="w-[290px] shrink-0 bg-white border-l border-slate-200 p-4 flex flex-col justify-between overflow-y-auto">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Page Inspector</h3>
          <p className="mt-2 text-xs text-slate-500 leading-relaxed">
            Select a page in the timeline or upload images to inspect dimensions, position, scaling, and background settings.
          </p>
        </div>

        {/* Global Background settings still accessible when empty */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <div className="text-xs font-semibold text-slate-800">Default Page Background</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['white', 'black', 'transparent', 'custom_color'] as BackgroundMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    background: { ...prev.background, mode },
                  }))
                }
                className={`py-1.5 px-2 rounded-md border text-[11px] font-medium capitalize cursor-pointer ${
                  project.background.mode === mode
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                {mode.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
      </aside>
    );
  }

  const asset = page.imageId ? assetsById[page.imageId] : undefined;
  const dims = getOrientedPageDimensionsPt(project.paper, page.orientationOverride);
  const effectiveFit = page.fitModeOverride || project.fitMode;
  const effectiveBg: BackgroundSettings = page.backgroundOverride || project.background;

  let effectiveDpi: number | null = null;
  let placedWIn = 0;
  let placedHIn = 0;

  if (asset && page.role !== 'blank') {
    const rot = getRotatedDimensions(asset.widthPx, asset.heightPx, page.rotation);
    const marginsPt = getEffectiveMarginsPt(project.margins, page.marginsOverride, project.bleed.gutterMm, activePageIndex);
    const placement = computeImagePlacementPt({
      pageWidthPt: dims.widthPt,
      pageHeightPt: dims.heightPt,
      bleedPt: project.bleed.mode === 'digital' ? 0 : toPoints(project.bleed.bleedMm, 'mm'),
      marginsPt,
      safeAreaPt: toPoints(project.bleed.safeAreaMm, 'mm'),
      fitMode: effectiveFit,
      imgWidthPx: rot.widthPx,
      imgHeightPx: rot.heightPx,
      dpi: project.quality.dpi,
      customTransform: page.customTransform,
    });
    placedWIn = placement.widthPt / 72;
    placedHIn = placement.heightPt / 72;
    effectiveDpi = Math.round(
      Math.min(rot.widthPx / Math.max(0.01, placedWIn), rot.heightPx / Math.max(0.01, placedHIn))
    );
  }

  const updateBackground = (patch: Partial<BackgroundSettings>) => {
    const nextBg: BackgroundSettings = { ...effectiveBg, ...patch };
    onUpdatePage(page.id, (p) => ({ ...p, backgroundOverride: nextBg }));
  };

  return (
    <aside className="w-[295px] lg:w-[310px] shrink-0 bg-white border-l border-slate-200 h-full overflow-y-auto p-4 space-y-5">
      <input
        ref={bgFileRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.tif,.tiff"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.[0]) {
            onUploadBackgroundImage(e.target.files[0], page.id);
          }
          e.target.value = '';
        }}
      />

      {/* Selected Page Header */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Page {activePageIndex + 1} Inspector
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onDownloadPagePng(activePageIndex)}
              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title="Download Page as PNG"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDuplicatePage(page.id)}
              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title="Duplicate Page"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRemovePage(page.id)}
              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:text-red-600 hover:bg-red-50 cursor-pointer"
              title="Remove Page"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] text-slate-600">Page Label</label>
            <input
              type="text"
              value={page.label}
              onChange={(e) => onUpdatePage(page.id, (p) => ({ ...p, label: e.target.value }))}
              className="w-full mt-0.5 px-2 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-600">Page Role</label>
            <select
              value={page.role}
              onChange={(e) =>
                onUpdatePage(page.id, (p) => ({ ...p, role: e.target.value as BookPage['role'] }))
              }
              className="w-full mt-0.5 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="interior">Interior Page</option>
              <option value="front_cover">Front Cover</option>
              <option value="back_cover">Back Cover</option>
              <option value="copyright">Copyright</option>
              <option value="front_matter">Front Matter</option>
              <option value="blank">Blank Page</option>
            </select>
          </div>
        </div>
      </div>

      {/* Image Dimensions Telemetry */}
      {asset && page.role !== 'blank' && (
        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="text-xs font-semibold text-slate-800">Image Dimensions</div>
          <div className="grid grid-cols-2 gap-y-1.5 text-xs">
            <span className="text-slate-500">Source Pixels</span>
            <span className="text-right font-mono tabular-nums text-slate-800">
              {asset.widthPx} × {asset.heightPx}
            </span>
            <span className="text-slate-500">Printed Size</span>
            <span className="text-right font-mono tabular-nums text-slate-800">
              {placedWIn.toFixed(2)} × {placedHIn.toFixed(2)} in
            </span>
            <span className="text-slate-500">Effective DPI</span>
            <span
              className={`text-right font-mono tabular-nums font-medium ${
                effectiveDpi !== null && effectiveDpi < project.quality.dpi * 0.7
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {effectiveDpi} DPI
            </span>
            <span className="text-slate-500">Format / Size</span>
            <span className="text-right font-mono tabular-nums text-slate-800">
              {asset.format.toUpperCase()} · {formatBytes(asset.sizeBytes)}
            </span>
          </div>

          {/* Quick Rotation */}
          <div className="pt-2 flex items-center justify-between">
            <span className="text-xs text-slate-600">Rotation ({page.rotation}°)</span>
            <div className="flex items-center gap-1">
              {([90, 180, 270] as const).map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => onRotatePage(page.id, deg)}
                  className="px-2 py-1 rounded border border-slate-200 text-[11px] font-mono text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-0.5"
                >
                  <RotateCw className="w-3 h-3" />
                  {deg}°
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Per-page Orientation & Fit Mode */}
      <div className="pt-3 border-t border-slate-200 space-y-2.5">
        <div className="text-xs font-semibold text-slate-800">Page Layout Override</div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] text-slate-600">Orientation</label>
            <select
              value={page.orientationOverride || 'inherit'}
              onChange={(e) => {
                const v = e.target.value;
                onUpdatePage(page.id, (p) => ({
                  ...p,
                  orientationOverride: v === 'inherit' ? null : (v as PageOrientation),
                }));
              }}
              className="w-full mt-0.5 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="inherit">Inherit ({project.paper.orientation})</option>
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
              <option value="square">Square</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] text-slate-600">Fitting Mode</label>
            <select
              value={page.fitModeOverride || 'inherit'}
              onChange={(e) => {
                const v = e.target.value;
                onUpdatePage(page.id, (p) => ({
                  ...p,
                  fitModeOverride: v === 'inherit' ? null : (v as ImageFitMode),
                }));
              }}
              className="w-full mt-0.5 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="inherit">Inherit ({project.fitMode})</option>
              <option value="fit">Fit to Page</option>
              <option value="fill">Fill Entire Page</option>
              <option value="stretch">Stretch to Page</option>
              <option value="original">Original Size</option>
              <option value="custom">Custom Position</option>
            </select>
          </div>
        </div>
      </div>

      {/* Position & Scaling Controls (Custom Position) */}
      <div className="pt-3 border-t border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800">Position & Scaling</span>
          <button
            type="button"
            onClick={() =>
              onUpdatePage(page.id, (p) => ({
                ...p,
                fitModeOverride: effectiveFit === 'custom' ? p.fitModeOverride : null,
                customTransform: {
                  xPct: 0,
                  yPct: 0,
                  widthPct: 100,
                  heightPct: 100,
                  lockAspect: true,
                  zoom: 1,
                },
              }))
            }
            className="inline-flex items-center gap-1 text-[11px] text-[#1D4ED8] hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        {effectiveFit !== 'custom' && (
          <button
            type="button"
            onClick={() => onUpdatePage(page.id, (p) => ({ ...p, fitModeOverride: 'custom' }))}
            className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Enable Custom Position for This Page
          </button>
        )}

        <div className={effectiveFit !== 'custom' ? 'opacity-50 pointer-events-none space-y-2.5' : 'space-y-2.5'}>
          <div>
            <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
              <span>Horizontal Offset (X)</span>
              <span className="font-mono">{page.customTransform.xPct}%</span>
            </div>
            <input
              type="range"
              min={-60}
              max={60}
              value={page.customTransform.xPct}
              onChange={(e) =>
                onUpdatePage(page.id, (p) => ({
                  ...p,
                  customTransform: { ...p.customTransform, xPct: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#1D4ED8]"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
              <span>Vertical Offset (Y)</span>
              <span className="font-mono">{page.customTransform.yPct}%</span>
            </div>
            <input
              type="range"
              min={-60}
              max={60}
              value={page.customTransform.yPct}
              onChange={(e) =>
                onUpdatePage(page.id, (p) => ({
                  ...p,
                  customTransform: { ...p.customTransform, yPct: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#1D4ED8]"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
              <span>Scale / Zoom</span>
              <span className="font-mono">{Math.round(page.customTransform.zoom * 100)}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={250}
              value={Math.round(page.customTransform.zoom * 100)}
              onChange={(e) =>
                onUpdatePage(page.id, (p) => ({
                  ...p,
                  customTransform: { ...p.customTransform, zoom: Number(e.target.value) / 100 },
                }))
              }
              className="w-full accent-[#1D4ED8]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-slate-600">Width %</label>
              <input
                type="number"
                min={10}
                max={200}
                value={page.customTransform.widthPct}
                onChange={(e) =>
                  onUpdatePage(page.id, (p) => ({
                    ...p,
                    customTransform: { ...p.customTransform, widthPct: Number(e.target.value) || 100 },
                  }))
                }
                className="w-full mt-0.5 px-2 py-1 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-600">Height %</label>
              <input
                type="number"
                min={10}
                max={200}
                disabled={page.customTransform.lockAspect}
                value={page.customTransform.heightPct}
                onChange={(e) =>
                  onUpdatePage(page.id, (p) => ({
                    ...p,
                    customTransform: { ...p.customTransform, heightPct: Number(e.target.value) || 100 },
                  }))
                }
                className="w-full mt-0.5 px-2 py-1 text-xs font-mono border border-slate-200 rounded-md disabled:bg-slate-100"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={page.customTransform.lockAspect}
              onChange={(e) =>
                onUpdatePage(page.id, (p) => ({
                  ...p,
                  customTransform: { ...p.customTransform, lockAspect: e.target.checked },
                }))
              }
              className="rounded border-slate-300 text-[#1D4ED8]"
            />
            Lock Aspect Ratio
          </label>
        </div>
      </div>

      {/* Background Settings */}
      <div className="pt-3 border-t border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800">Background</span>
          {page.backgroundOverride && (
            <button
              type="button"
              onClick={() => onUpdatePage(page.id, (p) => ({ ...p, backgroundOverride: null }))}
              className="text-[11px] text-slate-500 hover:underline cursor-pointer"
            >
              Use Global
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              ['white', 'White'],
              ['black', 'Black'],
              ['transparent', 'Transparent'],
              ['custom_color', 'Solid Color'],
            ] as [BackgroundMode, string][]
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => updateBackground({ mode })}
              className={`py-1.5 px-2 rounded-md border text-[11px] font-medium cursor-pointer ${
                effectiveBg.mode === mode
                  ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {effectiveBg.mode === 'custom_color' && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-600">Pick Color</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={effectiveBg.color || '#FFFFFF'}
                onChange={(e) => updateBackground({ mode: 'custom_color', color: e.target.value })}
                className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
              />
              <span className="text-xs font-mono text-slate-600">{effectiveBg.color}</span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => bgFileRef.current?.click()}
          className={`w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
            effectiveBg.mode === 'custom_image'
              ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          {effectiveBg.mode === 'custom_image' ? 'Change Background Image' : 'Custom Background Image'}
        </button>

        <button
          type="button"
          onClick={() =>
            onUpdateProject((prev) => ({
              ...prev,
              background: { ...effectiveBg },
              pages: prev.pages.map((p) => ({ ...p, backgroundOverride: null })),
            }))
          }
          className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Apply Background to All Pages
        </button>
      </div>
    </aside>
  );
};
