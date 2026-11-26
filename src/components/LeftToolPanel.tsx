import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  Copy,
  FileDown,
  FilePlus2,
  FolderUp,
  Hash,
  ImagePlus,
  Layers,
  Lock,
  Maximize,
  RefreshCw,
  RotateCw,
  Ruler,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BookPage,
  BookProjectState,
  CompressionLevel,
  ExportPreset,
  ImageFitMode,
  MarginPreset,
  MeasurementUnit,
  PageNumberFont,
  PageNumberFormat,
  PageNumberPosition,
  PageOrientation,
  PaperPresetId,
  TargetDpi,
  UploadedImageAsset,
  ValidationReport,
} from '../types/book.ts';
import {
  PAPER_PRESETS,
  formatBytes,
  formatMeasurement,
  getMarginPresetValues,
  getOrientedPageDimensionsPt,
} from '../utils/dimensions.ts';

export type SidebarTabId =
  | 'upload'
  | 'pages'
  | 'paper'
  | 'fitting'
  | 'margins'
  | 'numbering'
  | 'info'
  | 'export';

interface LeftToolPanelProps {
  activeTab: SidebarTabId;
  onSelectTab: (tab: SidebarTabId) => void;
  project: BookProjectState;
  assetsById: Record<string, UploadedImageAsset>;
  activePageIndex: number;
  selectedPageIds: Set<string>;
  uploadProgress: { active: boolean; completed: number; total: number; error: string | null };
  validation: ValidationReport;
  isGeneratingPdf: boolean;
  onUploadFiles: (files: FileList | File[]) => void;
  onReplacePageImage: (pageId: string, file: File) => void;
  onRemovePage: (pageId: string) => void;
  onUpdateProject: (updater: (prev: BookProjectState) => BookProjectState, recordHistory?: boolean) => void;
  onSortPages: (by: 'filename' | 'uploadTime') => void;
  onSelectAllPages: (select: boolean) => void;
  onDeleteSelectedPages: () => void;
  onRotatePages: (pageIds: string[], deltaDeg: 90 | 180 | 270) => void;
  onAddBlankPage: () => void;
  onDuplicatePage: (pageId: string) => void;
  onSetPageRole: (pageId: string, role: BookPage['role']) => void;
  onSelectPageIndex: (idx: number) => void;
  onOpenBatchResize: () => void;
  onOpenValidationModal: () => void;
  onPreviewPdf: () => void;
  onDownloadPdf: () => void;
}

const NAV_ITEMS: { id: SidebarTabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'upload', label: 'Upload', icon: Upload },
  { id: 'pages', label: 'Pages', icon: Layers },
  { id: 'paper', label: 'Paper', icon: Ruler },
  { id: 'fitting', label: 'Fitting', icon: Maximize },
  { id: 'margins', label: 'Margins', icon: Scissors },
  { id: 'numbering', label: 'Numbers', icon: Hash },
  { id: 'info', label: 'Book Info', icon: BookOpen },
  { id: 'export', label: 'Export', icon: FileDown },
];

export const LeftToolPanel: React.FC<LeftToolPanelProps> = ({
  activeTab,
  onSelectTab,
  project,
  assetsById,
  activePageIndex,
  selectedPageIds,
  uploadProgress,
  validation,
  isGeneratingPdf,
  onUploadFiles,
  onReplacePageImage,
  onRemovePage,
  onUpdateProject,
  onSortPages,
  onSelectAllPages,
  onDeleteSelectedPages,
  onRotatePages,
  onAddBlankPage,
  onDuplicatePage,
  onSetPageRole,
  onSelectPageIndex,
  onOpenBatchResize,
  onOpenValidationModal,
  onPreviewPdf,
  onDownloadPdf,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceTargetPageId, setReplaceTargetPageId] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Scope target for Orientation & Margins ("all" | "selected" | "current")
  const [orientationScope, setOrientationScope] = useState<'all' | 'selected' | 'current'>('all');
  const [marginScope, setMarginScope] = useState<'all' | 'selected' | 'current'>('all');

  const activePage = project.pages[activePageIndex];

  // Detect duplicate hashes and resolution stats across assets
  const hashCounts = new Map<string, number>();
  project.pages.forEach((p) => {
    if (p.imageId && assetsById[p.imageId]) {
      const h = assetsById[p.imageId].sha256;
      hashCounts.set(h, (hashCounts.get(h) || 0) + 1);
    }
  });

  // Detect inconsistent image dimensions (for Automatic Image Size Detection)
  const dimSignatureCounts = new Map<string, number>();
  project.pages.forEach((p) => {
    const a = p.imageId ? assetsById[p.imageId] : undefined;
    if (a) {
      const sig = `${a.widthPx}×${a.heightPx}`;
      dimSignatureCounts.set(sig, (dimSignatureCounts.get(sig) || 0) + 1);
    }
  });
  let dominantDimSig: string | null = null;
  let dominantDimCount = 0;
  dimSignatureCounts.forEach((count, sig) => {
    if (count > dominantDimCount) {
      dominantDimCount = count;
      dominantDimSig = sig;
    }
  });
  const inconsistentCount =
    dimSignatureCounts.size > 1
      ? Array.from(dimSignatureCounts.entries())
          .filter(([sig]) => sig !== dominantDimSig)
          .reduce((sum, [, c]) => sum + c, 0)
      : 0;

  const orientedDims = getOrientedPageDimensionsPt(project.paper);

  const handleDropFiles = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  const applyOrientation = (orientation: PageOrientation) => {
    onUpdateProject((prev) => {
      if (orientationScope === 'all') {
        return {
          ...prev,
          paper: { ...prev.paper, orientation },
          pages: prev.pages.map((p) => ({ ...p, orientationOverride: null })),
        };
      }
      if (orientationScope === 'selected') {
        return {
          ...prev,
          pages: prev.pages.map((p) =>
            selectedPageIds.has(p.id) ? { ...p, orientationOverride: orientation } : p
          ),
        };
      }
      if (orientationScope === 'current' && activePage) {
        return {
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === activePage.id ? { ...p, orientationOverride: orientation } : p
          ),
        };
      }
      return prev;
    });
  };

  const applyMargins = (patch: Partial<BookProjectState['margins']>) => {
    onUpdateProject((prev) => {
      const nextGlobal = { ...prev.margins, ...patch };
      if (marginScope === 'all') {
        return {
          ...prev,
          margins: nextGlobal,
          pages: prev.pages.map((p) => ({ ...p, marginsOverride: null })),
        };
      }
      if (marginScope === 'selected') {
        return {
          ...prev,
          pages: prev.pages.map((p) =>
            selectedPageIds.has(p.id)
              ? { ...p, marginsOverride: { ...(p.marginsOverride || prev.margins), ...patch } }
              : p
          ),
        };
      }
      if (marginScope === 'current' && activePage) {
        return {
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === activePage.id
              ? { ...p, marginsOverride: { ...(p.marginsOverride || prev.margins), ...patch } }
              : p
          ),
        };
      }
      return prev;
    });
  };

  return (
    <aside className="flex shrink-0 bg-white border-r border-slate-200 h-full overflow-hidden">
      {/* Left Icon Rail */}
      <nav className="w-[72px] border-r border-slate-200 bg-[#FAFAF9] flex flex-col items-center py-3 gap-1 shrink-0 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`w-[58px] py-2 px-1 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1D4ED8]/10 text-[#1D4ED8] font-semibold'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[10px] leading-tight whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Tool Drawer */}
      <div className="w-[310px] lg:w-[330px] flex flex-col h-full overflow-y-auto p-4 space-y-5 bg-white">
        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".png,.jpg,.jpeg,.webp,.tif,.tiff,image/png,image/jpeg,image/webp,image/tiff"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onUploadFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onUploadFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.tif,.tiff,image/png,image/jpeg,image/webp,image/tiff"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0] && replaceTargetPageId) {
              onReplacePageImage(replaceTargetPageId, e.target.files[0]);
            }
            e.target.value = '';
            setReplaceTargetPageId(null);
          }}
        />

        {/* SECTION 1: UPLOAD IMAGES */}
        {activeTab === 'upload' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Upload Images</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Supports PNG, JPG, JPEG, WEBP, and TIFF. Files remain private in local temporary workspace storage.
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={handleDropFiles}
              className={`border border-dashed rounded-xl p-5 text-center transition-colors ${
                isDraggingOver
                  ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                  : 'border-slate-300 bg-[#FAFAF9] hover:border-slate-400'
              }`}
            >
              <ImagePlus className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="mt-2 text-xs font-medium text-slate-800">
                Drag and drop book images here
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Any dimensions or aspect ratios
              </p>
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Browse Files
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  Folder
                </button>
              </div>
            </div>

            {uploadProgress.active && (
              <div className="p-3 rounded-lg border border-slate-200 bg-[#FAFAF9] space-y-1.5">
                <div className="flex justify-between text-xs text-slate-700 font-medium tabular-nums">
                  <span>Processing images...</span>
                  <span>
                    {uploadProgress.completed} / {uploadProgress.total}
                  </span>
                </div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1D4ED8] transition-all"
                    style={{
                      width: `${uploadProgress.total > 0 ? (uploadProgress.completed / uploadProgress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {uploadProgress.error && (
              <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                {uploadProgress.error}
              </div>
            )}

            {project.pages.length > 0 && (
              <>
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 tabular-nums">
                    Uploaded Pages ({project.pages.length})
                  </span>
                  <button
                    type="button"
                    onClick={onOpenBatchResize}
                    className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Batch Resize
                  </button>
                </div>

                {inconsistentCount > 0 && (
                  <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800 space-y-1">
                    <div className="flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Mixed image dimensions detected</span>
                    </div>
                    <p className="text-[11px] text-amber-700">
                      {inconsistentCount} image(s) differ from the dominant size ({dominantDimSig}). Use Batch Resize to normalize them.
                    </p>
                  </div>
                )}

                <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                  {project.pages.map((page, idx) => {
                    const asset = page.imageId ? assetsById[page.imageId] : undefined;
                    const isDuplicate = asset && (hashCounts.get(asset.sha256) || 0) > 1;
                    const isLowRes = asset && (asset.widthPx < 900 || asset.heightPx < 900);

                    return (
                      <div
                        key={page.id}
                        onClick={() => onSelectPageIndex(idx)}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border transition-colors cursor-pointer ${
                          idx === activePageIndex
                            ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="w-10 h-12 rounded bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                          {asset ? (
                            <img
                              src={asset.thumbUrl}
                              alt={page.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[10px] text-slate-400">Blank</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-slate-800 truncate">
                            {idx + 1}. {page.label}
                          </div>
                          {asset ? (
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                              {asset.widthPx}×{asset.heightPx} · {asset.format.toUpperCase()} · {formatBytes(asset.sizeBytes)}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400">Blank Page</div>
                          )}
                          {(isDuplicate || isLowRes) && (
                            <div className="flex items-center gap-2 text-[10px] text-amber-700 font-medium mt-0.5">
                              {isDuplicate && <span>Duplicate</span>}
                              {isDuplicate && isLowRes && <span>·</span>}
                              {isLowRes && <span>Low-Res Source</span>}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          {page.role !== 'blank' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplaceTargetPageId(page.id);
                                replaceInputRef.current?.click();
                              }}
                              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                              title="Replace Image"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemovePage(page.id)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            title="Remove Page"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* SECTION 2: MANAGE PAGES */}
        {activeTab === 'pages' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Manage Pages</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sort, batch select, assign covers, add blank pages, or rotate pages.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSortPages('filename')}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                Sort Name
              </button>
              <button
                type="button"
                onClick={() => onSortPages('uploadTime')}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                Sort Time
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onAddBlankPage}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Blank Page
              </button>
              <button
                type="button"
                disabled={!activePage}
                onClick={() => activePage && onDuplicatePage(activePage.id)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Duplicate
              </button>
            </div>

            {/* Batch Selection Bar */}
            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 tabular-nums">
                  Selection ({selectedPageIds.size} selected)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectAllPages(true)}
                    className="text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectAllPages(false)}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {[90, 180, 270].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    disabled={selectedPageIds.size === 0 && !activePage}
                    onClick={() => {
                      const ids =
                        selectedPageIds.size > 0
                          ? Array.from(selectedPageIds)
                          : activePage
                            ? [activePage.id]
                            : [];
                      onRotatePages(ids, deg as 90 | 180 | 270);
                    }}
                    className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3" />
                    {deg}°
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={selectedPageIds.size === 0}
                onClick={onDeleteSelectedPages}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-700 bg-red-50/50 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected ({selectedPageIds.size})
              </button>
            </div>

            {/* Active Page Role & Cover Assignment */}
            {activePage && (
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">
                  Active Page Assignment (Page {activePageIndex + 1})
                </div>
                <input
                  type="text"
                  value={activePage.label}
                  onChange={(e) => {
                    const val = e.target.value;
                    onUpdateProject((prev) => ({
                      ...prev,
                      pages: prev.pages.map((p) => (p.id === activePage.id ? { ...p, label: val } : p)),
                    }));
                  }}
                  placeholder="Page label"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetPageRole(activePage.id, 'front_cover')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                      activePage.role === 'front_cover'
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Set Front Cover
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetPageRole(activePage.id, 'back_cover')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                      activePage.role === 'back_cover'
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Set Back Cover
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetPageRole(activePage.id, 'copyright')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                      activePage.role === 'copyright'
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Copyright Page
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetPageRole(activePage.id, 'front_matter')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                      activePage.role === 'front_matter'
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Front Matter
                  </button>
                </div>
              </div>
            )}

            {/* Batch Resize Entry */}
            <div className="pt-3 border-t border-slate-200">
              <button
                type="button"
                disabled={project.pages.length === 0}
                onClick={onOpenBatchResize}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Batch Resize Images
              </button>
            </div>
          </div>
        )}

        {/* SECTION 3: PAPER SETTINGS */}
        {activeTab === 'paper' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Paper Size & Orientation</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose US, International, or custom book trim dimensions.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Paper Format</label>
              <select
                value={project.paper.preset}
                onChange={(e) => {
                  const preset = e.target.value as PaperPresetId;
                  const def = PAPER_PRESETS.find((p) => p.id === preset);
                  onUpdateProject((prev) => ({
                    ...prev,
                    paper: {
                      ...prev.paper,
                      preset,
                      customWidth: def && preset !== 'custom' ? def.width : prev.paper.customWidth,
                      customHeight: def && preset !== 'custom' ? def.height : prev.paper.customHeight,
                      unit: def && preset !== 'custom' ? def.unit : prev.paper.unit,
                    },
                  }));
                }}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                <optgroup label="US Paper Sizes">
                  {PAPER_PRESETS.filter((p) => p.group === 'US').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="International Paper Sizes">
                  {PAPER_PRESETS.filter((p) => p.group === 'International').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Custom">
                  <option value="custom">Custom Dimensions</option>
                </optgroup>
              </select>
            </div>

            {project.paper.preset === 'custom' && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-slate-600">Width</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    value={project.paper.customWidth}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        paper: { ...prev.paper, customWidth: Number(e.target.value) || 1 },
                      }))
                    }
                    className="w-full mt-1 px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-600">Height</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    value={project.paper.customHeight}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        paper: { ...prev.paper, customHeight: Number(e.target.value) || 1 },
                      }))
                    }
                    className="w-full mt-1 px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-600">Unit</label>
                  <select
                    value={project.paper.unit}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        paper: { ...prev.paper, unit: e.target.value as MeasurementUnit },
                      }))
                    }
                    className="w-full mt-1 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="in">in</option>
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                  </select>
                </div>
              </div>
            )}

            {/* Display Unit selector even for presets */}
            {project.paper.preset !== 'custom' && (
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600">Display Unit</span>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                  {(['in', 'mm', 'cm'] as MeasurementUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({ ...prev, paper: { ...prev.paper, unit: u } }))
                      }
                      className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                        project.paper.unit === u ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Orientation + Scope */}
            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-800">Orientation</label>
                <select
                  value={orientationScope}
                  onChange={(e) => setOrientationScope(e.target.value as 'all' | 'selected' | 'current')}
                  className="text-[11px] border border-slate-200 rounded-md px-2 py-1 bg-white text-slate-700"
                >
                  <option value="all">Apply to All Pages</option>
                  <option value="selected">Apply to Selected ({selectedPageIds.size})</option>
                  <option value="current">Current Page Only</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['portrait', 'landscape', 'square'] as PageOrientation[]).map((orient) => {
                  const isCurrentActive =
                    orientationScope === 'current' && activePage?.orientationOverride
                      ? activePage.orientationOverride === orient
                      : project.paper.orientation === orient;
                  return (
                    <button
                      key={orient}
                      type="button"
                      onClick={() => applyOrientation(orient)}
                      className={`py-2 px-2 rounded-lg border text-xs font-medium capitalize transition-colors cursor-pointer ${
                        isCurrentActive
                          ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {orient}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Dimension Preview Box */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-[#FAFAF9] space-y-2">
              <div className="text-xs font-semibold text-slate-800">Live Page Dimensions</div>
              <div className="flex items-center justify-center py-2">
                <div
                  style={{
                    width: `${Math.round((orientedDims.widthPt / Math.max(orientedDims.widthPt, orientedDims.heightPt)) * 72)}px`,
                    height: `${Math.round((orientedDims.heightPt / Math.max(orientedDims.widthPt, orientedDims.heightPt)) * 72)}px`,
                  }}
                  className="border-2 border-[#1D4ED8] bg-white rounded-xs shadow-xs flex items-center justify-center"
                >
                  <span className="text-[9px] font-mono text-slate-500">
                    {project.paper.orientation.slice(0, 4).toUpperCase()}
                  </span>
                </div>
              </div>
              <div className="text-center font-mono text-xs text-slate-700 tabular-nums">
                {formatMeasurement(orientedDims.widthPt, project.paper.unit)} ×{' '}
                {formatMeasurement(orientedDims.heightPt, project.paper.unit)}
              </div>
              <div className="text-center font-mono text-[11px] text-slate-500 tabular-nums">
                {formatMeasurement(orientedDims.widthPt, 'mm')} × {formatMeasurement(orientedDims.heightPt, 'mm')} (
                {Math.round(orientedDims.widthPt)} × {Math.round(orientedDims.heightPt)} pt)
              </div>
            </div>
          </div>
        )}

        {/* SECTION 4: IMAGE FITTING */}
        {activeTab === 'fitting' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Image Fitting & Placement</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Control how images scale and align within your page boundaries.
              </p>
            </div>

            <div className="space-y-2">
              {(
                [
                  {
                    id: 'fit',
                    title: 'Fit to Page',
                    desc: 'Preserves full image & aspect ratio inside margins.',
                  },
                  {
                    id: 'fill',
                    title: 'Fill Entire Page',
                    desc: 'Covers entire page (or bleed), cropping excess edges.',
                  },
                  {
                    id: 'stretch',
                    title: 'Stretch to Page',
                    desc: 'Forces image to match page dimensions (may distort).',
                  },
                  {
                    id: 'original',
                    title: 'Original Size (at DPI)',
                    desc: `Places at true physical size using ${project.quality.dpi} DPI.`,
                  },
                  {
                    id: 'custom',
                    title: 'Custom Position & Scale',
                    desc: 'Manual X/Y offset, width/height, and zoom controls.',
                  },
                ] as { id: ImageFitMode; title: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      fitMode: opt.id,
                      pages: prev.pages.map((p) => ({ ...p, fitModeOverride: null })),
                    }))
                  }
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    project.fitMode === opt.id
                      ? 'border-[#1D4ED8] bg-[#1D4ED8]/6'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">{opt.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            {project.fitMode === 'stretch' && (
              <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Stretch mode alters original aspect ratios when image proportions differ from the page.
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                onUpdateProject((prev) => ({
                  ...prev,
                  pages: prev.pages.map((p) => ({ ...p, fitModeOverride: null })),
                }))
              }
              className="w-full py-2 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Apply Fitting Mode to All Pages
            </button>
          </div>
        )}

        {/* SECTION 5: MARGINS & BLEED */}
        {activeTab === 'margins' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Margins & Print Bleed</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure page margins, safe zones, gutter, and press marks.
              </p>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Margin Scope</span>
              <select
                value={marginScope}
                onChange={(e) => setMarginScope(e.target.value as 'all' | 'selected' | 'current')}
                className="text-[11px] border border-slate-200 rounded-md px-2 py-1 bg-white"
              >
                <option value="all">All Pages</option>
                <option value="selected">Selected Pages ({selectedPageIds.size})</option>
                <option value="current">Current Page Only</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(['none', 'narrow', 'normal', 'wide', 'custom'] as MarginPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    if (preset === 'custom') {
                      applyMargins({ preset: 'custom' });
                    } else {
                      const vals = getMarginPresetValues(preset, project.margins.unit);
                      applyMargins({ preset, ...vals });
                    }
                  }}
                  className={`py-1.5 px-2 rounded-md border text-xs font-medium capitalize cursor-pointer ${
                    project.margins.preset === preset
                      ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {preset === 'none' ? 'No Margin' : preset}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                <div key={side}>
                  <label className="text-[11px] text-slate-600 capitalize">
                    {side} ({project.margins.unit})
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={project.margins[side]}
                    onChange={(e) =>
                      applyMargins({ preset: 'custom', [side]: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full mt-1 px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">Margin Unit</span>
              <select
                value={project.margins.unit}
                onChange={(e) => applyMargins({ unit: e.target.value as MeasurementUnit })}
                className="text-xs border border-slate-200 rounded-md px-2 py-1 bg-white"
              >
                <option value="in">Inches (in)</option>
                <option value="mm">Millimetres (mm)</option>
                <option value="cm">Centimetres (cm)</option>
              </select>
            </div>

            {/* Print & Bleed Section */}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-slate-800">Print & Bleed Mode</div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'digital', label: 'Digital' },
                  { id: 'print_ready', label: 'Print-Ready' },
                  { id: 'full_bleed', label: 'Full Bleed' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        bleed: {
                          ...prev.bleed,
                          mode: m.id as 'digital' | 'print_ready' | 'full_bleed',
                          bleedMm: m.id === 'digital' ? 0 : prev.bleed.bleedMm || 3,
                          bleedPreset: m.id === 'digital' ? '0' : prev.bleed.bleedMm === 5 ? '5' : '3',
                        },
                      }))
                    }
                    className={`py-1.5 px-2 rounded-md border text-xs font-medium cursor-pointer ${
                      project.bleed.mode === m.id
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {project.bleed.mode !== 'digital' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="text-[11px] text-slate-600">Bleed Allowance</label>
                    <div className="grid grid-cols-4 gap-1 mt-1">
                      {(['0', '3', '5', 'custom'] as const).map((bp) => (
                        <button
                          key={bp}
                          type="button"
                          onClick={() =>
                            onUpdateProject((prev) => ({
                              ...prev,
                              bleed: {
                                ...prev.bleed,
                                bleedPreset: bp,
                                bleedMm: bp === 'custom' ? prev.bleed.bleedMm : Number(bp),
                              },
                            }))
                          }
                          className={`py-1 rounded border text-[11px] font-mono cursor-pointer ${
                            project.bleed.bleedPreset === bp
                              ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                              : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          {bp === 'custom' ? 'Custom' : `${bp} mm`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {project.bleed.bleedPreset === 'custom' && (
                    <div>
                      <label className="text-[11px] text-slate-600">Custom Bleed (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="25"
                        value={project.bleed.bleedMm}
                        onChange={(e) =>
                          onUpdateProject((prev) => ({
                            ...prev,
                            bleed: { ...prev.bleed, bleedMm: Math.max(0, Number(e.target.value) || 0) },
                          }))
                        }
                        className="w-full mt-1 px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-600">Safe Area (mm)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={project.bleed.safeAreaMm}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        bleed: { ...prev.bleed, safeAreaMm: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                    className="w-full mt-1 px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-600">Gutter (mm)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={project.bleed.gutterMm}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        bleed: { ...prev.bleed, gutterMm: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                    className="w-full mt-1 px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.bleed.cropMarks}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        bleed: { ...prev.bleed, cropMarks: e.target.checked },
                      }))
                    }
                    className="rounded border-slate-300 text-[#1D4ED8]"
                  />
                  Include Crop Marks
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.bleed.registrationMarks}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        bleed: { ...prev.bleed, registrationMarks: e.target.checked },
                      }))
                    }
                    className="rounded border-slate-300 text-[#1D4ED8]"
                  />
                  Include Registration Marks
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.bleed.printBorder}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        bleed: { ...prev.bleed, printBorder: e.target.checked },
                      }))
                    }
                    className="rounded border-slate-300 text-[#1D4ED8]"
                  />
                  Draw Print Frame Border
                </label>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 6: PAGE NUMBERING */}
        {activeTab === 'numbering' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Page Numbering</h2>
                <p className="text-xs text-slate-500 mt-0.5">Configure position, typography, and front-matter rules.</p>
              </div>
              <input
                type="checkbox"
                checked={project.pageNumbering.enabled}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    pageNumbering: { ...prev.pageNumbering, enabled: e.target.checked },
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 text-[#1D4ED8]"
              />
            </div>

            {project.pageNumbering.enabled && (
              <div className="space-y-3.5">
                <div>
                  <label className="text-xs font-medium text-slate-700">Position</label>
                  <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                    {(
                      [
                        ['top_left', 'Top Left'],
                        ['top_center', 'Top Center'],
                        ['top_right', 'Top Right'],
                        ['bottom_left', 'Bot. Left'],
                        ['bottom_center', 'Bot. Center'],
                        ['bottom_right', 'Bot. Right'],
                      ] as [PageNumberPosition, string][]
                    ).map(([pos, label]) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() =>
                          onUpdateProject((prev) => ({
                            ...prev,
                            pageNumbering: { ...prev.pageNumbering, position: pos },
                          }))
                        }
                        className={`py-1.5 px-1.5 rounded-md border text-[11px] font-medium cursor-pointer ${
                          project.pageNumbering.position === pos
                            ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-600">Font Family</label>
                    <select
                      value={project.pageNumbering.fontFamily}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          pageNumbering: { ...prev.pageNumbering, fontFamily: e.target.value as PageNumberFont },
                        }))
                      }
                      className="w-full mt-1 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="Helvetica">Sans (Helvetica)</option>
                      <option value="Times-Roman">Serif (Times)</option>
                      <option value="Courier">Mono (Courier)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600">Font Size (pt)</label>
                    <input
                      type="number"
                      min="6"
                      max="36"
                      value={project.pageNumbering.fontSizePt}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          pageNumbering: { ...prev.pageNumbering, fontSizePt: Number(e.target.value) || 10 },
                        }))
                      }
                      className="w-full mt-1 px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-600">Format</label>
                    <select
                      value={project.pageNumbering.format}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          pageNumbering: { ...prev.pageNumbering, format: e.target.value as PageNumberFormat },
                        }))
                      }
                      className="w-full mt-1 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="numeric">1, 2, 3</option>
                      <option value="roman_lower">i, ii, iii</option>
                      <option value="roman_upper">I, II, III</option>
                      <option value="page_n">Page 1</option>
                      <option value="n_of_total">1 / Total</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600">Start At</label>
                    <input
                      type="number"
                      min="1"
                      value={project.pageNumbering.startNumber}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          pageNumbering: { ...prev.pageNumbering, startNumber: Math.max(1, Number(e.target.value) || 1) },
                        }))
                      }
                      className="w-full mt-1 px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-600">Font Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={project.pageNumbering.fontColor}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          pageNumbering: { ...prev.pageNumbering, fontColor: e.target.value },
                        }))
                      }
                      className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-slate-600">{project.pageNumbering.fontColor}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={project.pageNumbering.skipCover}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          pageNumbering: { ...prev.pageNumbering, skipCover: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-300 text-[#1D4ED8]"
                    />
                    Skip Front & Back Cover Pages
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={project.pageNumbering.skipCopyright}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          pageNumbering: { ...prev.pageNumbering, skipCopyright: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-300 text-[#1D4ED8]"
                    />
                    Skip Copyright Page
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={project.pageNumbering.frontMatterSeparate}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          pageNumbering: { ...prev.pageNumbering, frontMatterSeparate: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-300 text-[#1D4ED8]"
                    />
                    Roman Numerals for Front Matter
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* SECTION 7: BOOK INFORMATION */}
        {activeTab === 'info' && (
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Book Information</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure PDF document properties and publishing metadata.
              </p>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pb-2 border-b border-slate-200">
              <input
                type="checkbox"
                checked={project.metadata.embedMetadata}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    metadata: { ...prev.metadata, embedMetadata: e.target.checked },
                  }))
                }
                className="rounded border-slate-300 text-[#1D4ED8]"
              />
              Embed Document Metadata in PDF
            </label>

            {[
              { key: 'title', label: 'Book Title' },
              { key: 'subtitle', label: 'Subtitle' },
              { key: 'author', label: 'Author Name' },
              { key: 'publisher', label: 'Publisher Name' },
              { key: 'copyright', label: 'Copyright Notice' },
              { key: 'edition', label: 'Edition' },
              { key: 'publicationYear', label: 'Publication Year' },
              { key: 'language', label: 'Language' },
              { key: 'subject', label: 'Subject' },
              { key: 'keywords', label: 'Keywords (comma-separated)' },
            ].map((field) => (
              <div key={field.key}>
                <label className="text-[11px] font-medium text-slate-600">{field.label}</label>
                <input
                  type="text"
                  value={String(project.metadata[field.key as keyof BookProjectState['metadata']])}
                  onChange={(e) => {
                    const val = e.target.value;
                    onUpdateProject((prev) => ({
                      ...prev,
                      metadata: { ...prev.metadata, [field.key]: val },
                    }));
                  }}
                  className="w-full mt-0.5 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            ))}
          </div>
        )}

        {/* SECTION 8: QUALITY, COMPRESSION & PDF EXPORT */}
        {activeTab === 'export' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Quality & PDF Export</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Resolution, compression, security, and pre-flight validation.
              </p>
            </div>

            {/* DPI Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-800">Target Resolution (DPI)</label>
              <select
                value={project.quality.dpi}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    quality: { ...prev.quality, dpi: Number(e.target.value) as TargetDpi },
                  }))
                }
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value={72}>72 DPI – Screen Viewing</option>
                <option value={96}>96 DPI – Digital Viewing</option>
                <option value={150}>150 DPI – Standard Quality</option>
                <option value={300}>300 DPI – High-Quality Printing</option>
                <option value={600}>600 DPI – High-Resolution Output</option>
              </select>
              <p className="text-[11px] text-slate-500 leading-snug">
                Sets print scaling density. Higher DPI does not add detail to low-resolution source images.
              </p>
            </div>

            {/* Compression */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <label className="text-xs font-semibold text-slate-800">PDF Compression</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'low', label: 'Low', q: 95 },
                    { id: 'balanced', label: 'Balanced', q: 85 },
                    { id: 'high', label: 'High', q: 62 },
                  ] as { id: CompressionLevel; label: string; q: number }[]
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        quality: { ...prev.quality, compression: c.id, jpegQuality: c.q },
                      }))
                    }
                    className={`py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                      project.quality.compression === c.id
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
                  <span>JPEG Quality</span>
                  <span className="font-mono">{project.quality.jpegQuality}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={project.quality.jpegQuality}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      quality: { ...prev.quality, jpegQuality: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-[#1D4ED8]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.quality.compressBeforeEmbed}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        quality: { ...prev.quality, compressBeforeEmbed: e.target.checked },
                      }))
                    }
                    className="rounded border-slate-300 text-[#1D4ED8]"
                  />
                  Optimize & downsample images before embed
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.quality.preserveOriginal}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        quality: { ...prev.quality, preserveOriginal: e.target.checked },
                      }))
                    }
                    className="rounded border-slate-300 text-[#1D4ED8]"
                  />
                  Preserve original image quality
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.quality.lossless}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        quality: { ...prev.quality, lossless: e.target.checked },
                      }))
                    }
                    className="rounded border-slate-300 text-[#1D4ED8]"
                  />
                  Enable lossless PNG embedding
                </label>
              </div>
            </div>

            {/* Export Options & Security */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <div>
                <label className="text-xs font-semibold text-slate-800">Export Format Preset</label>
                <select
                  value={project.exportSettings.preset}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      exportSettings: { ...prev.exportSettings, preset: e.target.value as ExportPreset },
                    }))
                  }
                  className="w-full mt-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="standard">Standard PDF</option>
                  <option value="high_quality">High-Quality PDF</option>
                  <option value="print_ready">Print-Ready PDF</option>
                  <option value="compressed">Compressed PDF (Small Size)</option>
                  <option value="pdf_a">PDF/A-2b (Archival)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600">Output Filename</label>
                <div className="flex items-center mt-1">
                  <input
                    type="text"
                    value={project.exportSettings.filename}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        exportSettings: { ...prev.exportSettings, filename: e.target.value },
                      }))
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs border border-r-0 border-slate-200 rounded-l-lg"
                  />
                  <span className="px-2 py-1.5 text-xs font-mono bg-slate-100 border border-slate-200 rounded-r-lg text-slate-600">
                    .pdf
                  </span>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={project.exportSettings.passwordProtect}
                  disabled={project.exportSettings.preset === 'pdf_a'}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      exportSettings: { ...prev.exportSettings, passwordProtect: e.target.checked },
                    }))
                  }
                  className="rounded border-slate-300 text-[#1D4ED8]"
                />
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                Password-protect PDF
              </label>

              {project.exportSettings.passwordProtect && project.exportSettings.preset !== 'pdf_a' && (
                <input
                  type="password"
                  placeholder="Enter open password"
                  value={project.exportSettings.userPassword}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      exportSettings: { ...prev.exportSettings, userPassword: e.target.value },
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              )}

              <div className="flex items-center justify-between text-xs text-slate-700">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.exportSettings.allowCopying}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        exportSettings: { ...prev.exportSettings, allowCopying: e.target.checked },
                      }))
                    }
                  />
                  Allow copying
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.exportSettings.allowPrinting}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        exportSettings: { ...prev.exportSettings, allowPrinting: e.target.checked },
                      }))
                    }
                  />
                  Allow printing
                </label>
              </div>
            </div>

            {/* Pre-Flight Summary & Actions */}
            <div className="p-3 rounded-xl border border-slate-200 bg-[#FAFAF9] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Estimated PDF Size</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatBytes(validation.estimatedSizeBytes)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Pre-Flight Status</span>
                <button
                  type="button"
                  onClick={onOpenValidationModal}
                  className={`inline-flex items-center gap-1 font-medium cursor-pointer hover:underline ${
                    validation.totalErrors > 0
                      ? 'text-red-600'
                      : validation.totalWarnings > 0
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {validation.totalErrors === 0 && validation.totalWarnings === 0 ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {validation.totalErrors} Err · {validation.totalWarnings} Warn
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={project.pages.length === 0 || isGeneratingPdf}
                onClick={onPreviewPdf}
                className="py-2 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Preview PDF
              </button>
              <button
                type="button"
                disabled={project.pages.length === 0 || isGeneratingPdf}
                onClick={onDownloadPdf}
                className="py-2 px-3 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] disabled:opacity-40 cursor-pointer"
              >
                {isGeneratingPdf ? 'Building...' : 'Download PDF'}
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
