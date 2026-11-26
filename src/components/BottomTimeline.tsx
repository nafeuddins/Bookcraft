import React, { useState } from 'react';
import { AlertTriangle, FilePlus2, GripVertical } from 'lucide-react';
import type { BookPage, UploadedImageAsset, ValidationIssue } from '../types/book.ts';

interface BottomTimelineProps {
  pages: BookPage[];
  assetsById: Record<string, UploadedImageAsset>;
  activePageIndex: number;
  selectedPageIds: Set<string>;
  issuesByPageIndex: Map<number, ValidationIssue[]>;
  onSelectPageIndex: (index: number) => void;
  onToggleSelectPage: (pageId: string) => void;
  onReorderPages: (fromIndex: number, toIndex: number) => void;
  onAddBlankPage: () => void;
}

const ROLE_LABELS: Record<BookPage['role'], string> = {
  interior: '',
  front_cover: 'Front Cover',
  back_cover: 'Back Cover',
  copyright: 'Copyright',
  front_matter: 'Front Matter',
  blank: 'Blank',
};

export const BottomTimeline: React.FC<BottomTimelineProps> = ({
  pages,
  assetsById,
  activePageIndex,
  selectedPageIds,
  issuesByPageIndex,
  onSelectPageIndex,
  onToggleSelectPage,
  onReorderPages,
  onAddBlankPage,
}) => {
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  return (
    <section className="h-[152px] shrink-0 bg-white border-t border-slate-200 flex flex-col">
      {/* Timeline Header Bar */}
      <div className="h-8 px-4 border-b border-slate-200/80 flex items-center justify-between text-xs bg-[#FAFAF9]">
        <div className="flex items-center gap-3 text-slate-600 tabular-nums">
          <span className="font-semibold text-slate-800">Page Timeline</span>
          <span aria-hidden="true">·</span>
          <span>
            {pages.length} {pages.length === 1 ? 'page' : 'pages'}
          </span>
          {selectedPageIds.size > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#1D4ED8] font-medium">{selectedPageIds.size} selected</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-[11px] text-slate-400">
            Drag thumbnails to reorder pages
          </span>
          <button
            type="button"
            onClick={onAddBlankPage}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Add Blank Page
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Strip */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden px-4 py-2 flex items-center gap-3">
        {pages.length === 0 ? (
          <div className="w-full text-center text-xs text-slate-400">
            Uploaded pages will appear here in book sequence.
          </div>
        ) : (
          pages.map((page, index) => {
            const asset = page.imageId ? assetsById[page.imageId] : undefined;
            const isActive = index === activePageIndex;
            const isSelected = selectedPageIds.has(page.id);
            const pageIssues = issuesByPageIndex.get(index) || [];
            const hasError = pageIssues.some((i) => i.severity === 'error');
            const hasWarn = pageIssues.some((i) => i.severity === 'warning');
            const roleLabel = ROLE_LABELS[page.role];

            return (
              <div
                key={page.id}
                draggable
                onDragStart={() => setDragFromIdx(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverIdx !== index) setDragOverIdx(index);
                }}
                onDragLeave={() => {
                  if (dragOverIdx === index) setDragOverIdx(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFromIdx !== null && dragFromIdx !== index) {
                    onReorderPages(dragFromIdx, index);
                  }
                  setDragFromIdx(null);
                  setDragOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragFromIdx(null);
                  setDragOverIdx(null);
                }}
                onClick={() => onSelectPageIndex(index)}
                className={`group relative flex flex-col items-center shrink-0 w-[76px] cursor-pointer select-none transition-transform ${
                  dragOverIdx === index ? 'scale-105' : ''
                }`}
              >
                <div
                  className={`relative w-[68px] h-[82px] rounded-md border bg-slate-50 overflow-hidden flex items-center justify-center transition-all ${
                    isActive
                      ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/25'
                      : dragOverIdx === index
                        ? 'border-[#1D4ED8] border-dashed'
                        : 'border-slate-200 group-hover:border-slate-400'
                  }`}
                >
                  {/* Selection Checkbox */}
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => onToggleSelectPage(page.id)}
                    aria-label={`Select page ${index + 1}`}
                    className={`absolute top-1 left-1 z-10 w-3.5 h-3.5 rounded border-slate-300 text-[#1D4ED8] cursor-pointer transition-opacity ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  />

                  {/* Drag Grip */}
                  <GripVertical className="absolute top-1 right-0.5 z-10 w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100" />

                  {/* Warning / Error indicator */}
                  {(hasError || hasWarn) && (
                    <span
                      title={pageIssues.map((i) => i.message).join('\n')}
                      className={`absolute bottom-1 right-1 z-10 p-0.5 rounded bg-white/90 ${
                        hasError ? 'text-red-600' : 'text-amber-600'
                      }`}
                    >
                      <AlertTriangle className="w-3 h-3" />
                    </span>
                  )}

                  {asset && page.role !== 'blank' ? (
                    <img
                      src={asset.thumbUrl}
                      alt={page.label}
                      referrerPolicy="no-referrer"
                      style={{
                        transform: page.rotation !== 0 ? `rotate(${page.rotation}deg)` : undefined,
                      }}
                      className="max-w-full max-h-full object-contain pointer-events-none"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400 font-medium">Blank</span>
                  )}
                </div>

                {/* Page number & clean unboxed role label beneath thumbnail */}
                <div className="mt-1 w-full text-center leading-tight">
                  <div className="text-[11px] font-mono tabular-nums text-slate-700 font-medium">
                    {index + 1}
                    {roleLabel ? ` · ${roleLabel}` : ''}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
