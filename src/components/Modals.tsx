import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Keyboard,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { ValidationIssue, ValidationReport } from '../types/book.ts';
import { formatBytes } from '../utils/dimensions.ts';

interface ValidationModalProps {
  open: boolean;
  report: ValidationReport;
  onClose: () => void;
  onJumpToPage: (pageIndex: number) => void;
  onFixIssue: (issue: ValidationIssue) => void;
  onProceedExport: () => void;
}

export const ValidationModal: React.FC<ValidationModalProps> = ({
  open,
  report,
  onClose,
  onJumpToPage,
  onFixIssue,
  onProceedExport,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Document Validation Report</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatic pre-flight inspection before PDF generation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Metrics Grid */}
        <div className="grid grid-cols-5 divide-x divide-slate-200 border-b border-slate-200 bg-[#FAFAF9]">
          <div className="p-3 text-center">
            <div className="text-[11px] text-slate-500">Images</div>
            <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              {report.totalImages}
            </div>
          </div>
          <div className="p-3 text-center">
            <div className="text-[11px] text-slate-500">Pages</div>
            <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              {report.totalPages}
            </div>
          </div>
          <div className="p-3 text-center">
            <div className="text-[11px] text-slate-500">Warnings</div>
            <div className="text-sm font-mono font-semibold text-amber-700 tabular-nums mt-0.5">
              {report.totalWarnings}
            </div>
          </div>
          <div className="p-3 text-center">
            <div className="text-[11px] text-slate-500">Errors</div>
            <div className="text-sm font-mono font-semibold text-red-600 tabular-nums mt-0.5">
              {report.totalErrors}
            </div>
          </div>
          <div className="p-3 text-center">
            <div className="text-[11px] text-slate-500">Est. Size</div>
            <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatBytes(report.estimatedSizeBytes)}
            </div>
          </div>
        </div>

        {/* Issues List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          {report.issues.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">All checks passed</div>
              <p className="text-xs text-slate-500">
                No missing images, resolution alerts, or boundary conflicts detected.
              </p>
            </div>
          ) : (
            report.issues.map((issue) => (
              <div
                key={issue.id}
                className="p-3 rounded-lg border border-slate-200 bg-white flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {issue.severity === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-800">{issue.message}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {issue.severity === 'error' ? 'Error' : 'Warning'}
                      {issue.pageIndex !== null && (
                        <>
                          {' · '}
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToPage(issue.pageIndex!);
                              onClose();
                            }}
                            className="text-[#1D4ED8] hover:underline cursor-pointer"
                          >
                            Inspect Page {issue.pageIndex + 1}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {issue.fixAction && issue.fixLabel && (
                  <button
                    type="button"
                    onClick={() => onFixIssue(issue)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {issue.fixLabel}
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 bg-[#FAFAF9] rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={report.totalPages === 0 || report.totalErrors > 0}
            onClick={() => {
              onClose();
              onProceedExport();
            }}
            className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] disabled:opacity-40 cursor-pointer"
          >
            Export PDF Now
          </button>
        </div>
      </div>
    </div>
  );
};

interface PdfPreviewModalProps {
  pdfUrl: string | null;
  filename: string;
  onClose: () => void;
  onDownload: () => void;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  pdfUrl,
  filename,
  onClose,
  onDownload,
}) => {
  if (!pdfUrl) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full h-[90vh] flex flex-col shadow-xl">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Generated PDF Proof Preview</h3>
            <p className="text-xs text-slate-500 font-mono">{filename}.pdf</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDownload}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 bg-slate-100 p-2 overflow-hidden">
          <iframe
            src={pdfUrl}
            title="Generated PDF Preview"
            className="w-full h-full rounded-lg border border-slate-200 bg-white"
          />
        </div>
      </div>
    </div>
  );
};

interface BatchResizeModalProps {
  open: boolean;
  totalPages: number;
  selectedCount: number;
  isProcessing: boolean;
  onClose: () => void;
  onApplyResize: (params: {
    scope: 'all' | 'selected';
    targetWidthPx: number;
    targetHeightPx: number;
    fit: 'contain' | 'cover' | 'fill';
  }) => void;
}

export const BatchResizeModal: React.FC<BatchResizeModalProps> = ({
  open,
  totalPages,
  selectedCount,
  isProcessing,
  onClose,
  onApplyResize,
}) => {
  const [scope, setScope] = useState<'all' | 'selected'>(selectedCount > 0 ? 'selected' : 'all');
  const [targetWidthPx, setTargetWidthPx] = useState(2400);
  const [targetHeightPx, setTargetHeightPx] = useState(3000);
  const [fit, setFit] = useState<'contain' | 'cover' | 'fill'>('contain');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#1D4ED8]" />
            <h3 className="text-sm font-semibold text-slate-900">Batch Resize Images</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Normalize images with mixed dimensions to a consistent pixel resolution before building your PDF book.
          </p>

          <div>
            <label className="text-xs font-medium text-slate-700">Target Scope</label>
            <div className="grid grid-cols-2 gap-2 mt-1.5">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                  scope === 'all'
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                All Images ({totalPages})
              </button>
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => setScope('selected')}
                className={`py-2 px-3 rounded-lg border text-xs font-medium disabled:opacity-40 cursor-pointer ${
                  scope === 'selected'
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                Selected ({selectedCount})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Width (px)</label>
              <input
                type="number"
                min={64}
                max={8000}
                value={targetWidthPx}
                onChange={(e) => setTargetWidthPx(Number(e.target.value) || 1200)}
                className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Height (px)</label>
              <input
                type="number"
                min={64}
                max={8000}
                value={targetHeightPx}
                onChange={(e) => setTargetHeightPx(Number(e.target.value) || 1600)}
                className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700">Resize Strategy</label>
            <select
              value={fit}
              onChange={(e) => setFit(e.target.value as 'contain' | 'cover' | 'fill')}
              className="w-full mt-1 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="contain">Contain (Pad cleanly to preserve full art)</option>
              <option value="cover">Cover (Crop edges to fill exact dimensions)</option>
              <option value="fill">Stretch to exact pixels</option>
            </select>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 bg-[#FAFAF9] rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onApplyResize({ scope, targetWidthPx, targetHeightPx, fit })}
            className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] disabled:opacity-40 cursor-pointer"
          >
            {isProcessing ? 'Resizing...' : 'Resize Images'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ShortcutsModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  if (!open) return null;

  const shortcuts = [
    ['← / →', 'Previous / Next Page'],
    ['Ctrl / Cmd + Z', 'Undo last change'],
    ['Ctrl / Cmd + Shift + Z', 'Redo change'],
    ['R', 'Rotate active page 90°'],
    ['Delete / Backspace', 'Delete active page'],
    ['Ctrl / Cmd + S', 'Export project JSON'],
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-sm w-full shadow-xl">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#1D4ED8]" />
            <h3 className="text-sm font-semibold text-slate-900">Keyboard Shortcuts</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 divide-y divide-slate-100">
          {shortcuts.map(([keys, desc]) => (
            <div key={keys} className="py-2 flex items-center justify-between text-xs">
              <span className="text-slate-600">{desc}</span>
              <span className="font-mono text-[11px] text-slate-800 bg-slate-100 px-2 py-0.5 rounded">{keys}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
