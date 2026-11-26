import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderOpen,
  Keyboard,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
} from 'lucide-react';
import { BottomTimeline } from './components/BottomTimeline.tsx';
import { LeftToolPanel, type SidebarTabId } from './components/LeftToolPanel.tsx';
import {
  BatchResizeModal,
  PdfPreviewModal,
  ShortcutsModal,
  ValidationModal,
} from './components/Modals.tsx';
import { PageCanvasPreview, type PreviewMode } from './components/PageCanvasPreview.tsx';
import { RightInspector } from './components/RightInspector.tsx';
import type {
  BookPage,
  BookProjectState,
  UploadedImageAsset,
  ValidationIssue,
} from './types/book.ts';
import {
  DEFAULT_BOOK_PROJECT,
  STORAGE_KEY_ASSETS,
  STORAGE_KEY_PROJECT,
} from './utils/defaults.ts';
import {
  getMarginPresetValues,
  validateBookProject,
} from './utils/dimensions.ts';

function makePageFromAsset(asset: UploadedImageAsset): BookPage {
  return {
    id: crypto.randomUUID(),
    label: asset.originalName.replace(/\.[^.]+$/, '') || 'Page',
    role: 'interior',
    imageId: asset.id,
    rotation: 0,
    orientationOverride: null,
    marginsOverride: null,
    fitModeOverride: null,
    customTransform: {
      xPct: 0,
      yPct: 0,
      widthPct: 100,
      heightPct: 100,
      lockAspect: true,
      zoom: 1,
    },
    backgroundOverride: null,
  };
}

export default function App() {
  const [project, setProject] = useState<BookProjectState>(DEFAULT_BOOK_PROJECT);
  const [assetsById, setAssetsById] = useState<Record<string, UploadedImageAsset>>({});
  const [historyPast, setHistoryPast] = useState<BookProjectState[]>([]);
  const [historyFuture, setHistoryFuture] = useState<BookProjectState[]>([]);

  const [activeTab, setActiveTab] = useState<SidebarTabId>('upload');
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [comparePageIndex, setComparePageIndex] = useState(0);
  const [selectedPageIds, setSelectedPageIds] = useState<Set<string>>(new Set());

  const [previewMode, setPreviewMode] = useState<PreviewMode>('single');
  const [zoom, setZoom] = useState(1);
  const [showGuides, setShowGuides] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [uploadProgress, setUploadProgress] = useState<{
    active: boolean;
    completed: number;
    total: number;
    error: string | null;
  }>({ active: false, completed: 0, total: 0, error: null });

  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isResizingBatch, setIsResizingBatch] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [showValidationModal, setShowValidationModal] = useState(false);
  const [showBatchResizeModal, setShowBatchResizeModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  const [toast, setToast] = useState<{ kind: 'info' | 'error'; message: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const showNotice = useCallback((message: string, kind: 'info' | 'error' = 'info') => {
    setToast({ kind, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Automatic Project Recovery on Mount
  useEffect(() => {
    let cancelled = false;
    async function restoreAutosave() {
      try {
        const rawProj = localStorage.getItem(STORAGE_KEY_PROJECT);
        const rawAssets = localStorage.getItem(STORAGE_KEY_ASSETS);
        if (!rawProj) return;
        const parsedProj = JSON.parse(rawProj) as BookProjectState;
        const parsedAssets = rawAssets ? (JSON.parse(rawAssets) as Record<string, UploadedImageAsset>) : {};

        // Verify which asset IDs are still alive on the server
        const verifiedAssets: Record<string, UploadedImageAsset> = {};
        const entries = Object.entries(parsedAssets);
        await Promise.all(
          entries.map(async ([id, asset]) => {
            try {
              const resp = await fetch(asset.thumbUrl, { method: 'HEAD' });
              if (resp.ok) verifiedAssets[id] = asset;
            } catch {
              // Ignore expired asset
            }
          })
        );

        if (cancelled) return;
        setAssetsById(verifiedAssets);
        setProject({
          ...DEFAULT_BOOK_PROJECT,
          ...parsedProj,
          pages: Array.isArray(parsedProj.pages)
            ? parsedProj.pages.filter((p) => p.role === 'blank' || (p.imageId && verifiedAssets[p.imageId]))
            : [],
        });
        if (parsedProj.pages?.length > 0) {
          showNotice('Recovered your previous book project from autosave.');
        }
      } catch {
        // Ignore malformed localStorage
      }
    }
    restoreAutosave();
    return () => {
      cancelled = true;
    };
  }, [showNotice]);

  // Persist Autosave (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY_PROJECT, JSON.stringify(project));
        localStorage.setItem(STORAGE_KEY_ASSETS, JSON.stringify(assetsById));
      } catch {
        // Storage quota exceeded - ignore
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [project, assetsById]);

  const updateProject = useCallback(
    (updater: (prev: BookProjectState) => BookProjectState, recordHistory = true) => {
      setProject((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (recordHistory) {
          setHistoryPast((past) => [...past.slice(-39), prev]);
          setHistoryFuture([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setProject((curr) => {
        setHistoryFuture((f) => [curr, ...f.slice(0, 39)]);
        return previous;
      });
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setProject((curr) => {
        setHistoryPast((p) => [...p.slice(-39), curr]);
        return next;
      });
      return future.slice(1);
    });
  }, []);

  // Clamp activePageIndex when pages shrink
  useEffect(() => {
    if (project.pages.length === 0 && activePageIndex !== 0) {
      setActivePageIndex(0);
    } else if (project.pages.length > 0 && activePageIndex >= project.pages.length) {
      setActivePageIndex(project.pages.length - 1);
    }
    if (project.pages.length > 0 && comparePageIndex >= project.pages.length) {
      setComparePageIndex(project.pages.length - 1);
    }
  }, [project.pages.length, activePageIndex, comparePageIndex]);

  const validation = useMemo(
    () => validateBookProject(project, assetsById),
    [project, assetsById]
  );

  const issuesByPageIndex = useMemo(() => {
    const map = new Map<number, ValidationIssue[]>();
    for (const issue of validation.issues) {
      if (issue.pageIndex !== null) {
        const arr = map.get(issue.pageIndex) || [];
        arr.push(issue);
        map.set(issue.pageIndex, arr);
      }
    }
    return map;
  }, [validation]);

  // Batch upload files in chunks of 15
  const handleUploadFiles = useCallback(
    async (inputFiles: FileList | File[]) => {
      const supported = Array.from(inputFiles).filter((f) =>
        /\.(png|jpe?g|webp|tiff?)$/i.test(f.name) || f.type.startsWith('image/')
      );
      if (supported.length === 0) {
        setUploadProgress({
          active: false,
          completed: 0,
          total: 0,
          error: 'No supported images found (PNG, JPG, JPEG, WEBP, TIFF).',
        });
        return;
      }

      setUploadProgress({ active: true, completed: 0, total: supported.length, error: null });
      const newAssets: UploadedImageAsset[] = [];
      const chunkSize = 15;

      try {
        for (let i = 0; i < supported.length; i += chunkSize) {
          const chunk = supported.slice(i, i + chunkSize);
          const formData = new FormData();
          for (const file of chunk) {
            formData.append('images', file);
          }

          const resp = await fetch('/api/upload', {
            method: 'POST',
            body: formData,
          });
          const data = await resp.json();
          if (!resp.ok) {
            throw new Error(data.error || 'Upload failed');
          }
          newAssets.push(...(data.assets as UploadedImageAsset[]));
          setUploadProgress({
            active: true,
            completed: Math.min(supported.length, i + chunk.length),
            total: supported.length,
            error: null,
          });
        }

        setAssetsById((prev) => {
          const copy = { ...prev };
          for (const a of newAssets) copy[a.id] = a;
          return copy;
        });

        updateProject((prev) => ({
          ...prev,
          pages: [...prev.pages, ...newAssets.map(makePageFromAsset)],
        }));

        setUploadProgress({ active: false, completed: supported.length, total: supported.length, error: null });
        showNotice(`Added ${newAssets.length} image${newAssets.length === 1 ? '' : 's'} to your book.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Image upload failed';
        setUploadProgress({ active: false, completed: 0, total: 0, error: msg });
      }
    },
    [updateProject, showNotice]
  );

  const handleReplacePageImage = useCallback(
    async (pageId: string, file: File) => {
      const formData = new FormData();
      formData.append('images', file);
      try {
        const resp = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await resp.json();
        if (!resp.ok || !data.assets?.[0]) {
          throw new Error(data.error || 'Replace failed');
        }
        const asset = data.assets[0] as UploadedImageAsset;
        setAssetsById((prev) => ({ ...prev, [asset.id]: asset }));
        updateProject((prev) => ({
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  imageId: asset.id,
                  role: p.role === 'blank' ? 'interior' : p.role,
                  label: asset.originalName.replace(/\.[^.]+$/, ''),
                }
              : p
          ),
        }));
        showNotice(`Replaced image with ${asset.originalName}`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Failed to replace image', 'error');
      }
    },
    [updateProject, showNotice]
  );

  const handleUploadBackgroundImage = useCallback(
    async (file: File, applyToPageId: string | null) => {
      const formData = new FormData();
      formData.append('images', file);
      try {
        const resp = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await resp.json();
        if (!resp.ok || !data.assets?.[0]) throw new Error(data.error || 'Upload failed');
        const asset = data.assets[0] as UploadedImageAsset;
        setAssetsById((prev) => ({ ...prev, [asset.id]: asset }));
        updateProject((prev) => {
          if (applyToPageId) {
            return {
              ...prev,
              pages: prev.pages.map((p) =>
                p.id === applyToPageId
                  ? {
                      ...p,
                      backgroundOverride: {
                        mode: 'custom_image',
                        color: prev.background.color,
                        imageId: asset.id,
                      },
                    }
                  : p
              ),
            };
          }
          return {
            ...prev,
            background: { mode: 'custom_image', color: prev.background.color, imageId: asset.id },
          };
        });
        showNotice('Custom background image applied.');
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Background upload failed', 'error');
      }
    },
    [updateProject, showNotice]
  );

  const handleRemovePage = useCallback(
    (pageId: string) => {
      updateProject((prev) => ({
        ...prev,
        pages: prev.pages.filter((p) => p.id !== pageId),
      }));
      setSelectedPageIds((prev) => {
        const next = new Set(prev);
        next.delete(pageId);
        return next;
      });
    },
    [updateProject]
  );

  const handleReorderPages = useCallback(
    (fromIndex: number, toIndex: number) => {
      updateProject((prev) => {
        const nextPages = [...prev.pages];
        const [moved] = nextPages.splice(fromIndex, 1);
        if (!moved) return prev;
        nextPages.splice(toIndex, 0, moved);
        return { ...prev, pages: nextPages };
      });
      setActivePageIndex(toIndex);
    },
    [updateProject]
  );

  const handleSortPages = useCallback(
    (by: 'filename' | 'uploadTime') => {
      updateProject((prev) => {
        const sorted = [...prev.pages].sort((a, b) => {
          const assetA = a.imageId ? assetsById[a.imageId] : undefined;
          const assetB = b.imageId ? assetsById[b.imageId] : undefined;
          if (by === 'filename') {
            return (assetA?.originalName || a.label).localeCompare(
              assetB?.originalName || b.label,
              undefined,
              { numeric: true, sensitivity: 'base' }
            );
          }
          return (assetA?.uploadedAt || 0) - (assetB?.uploadedAt || 0);
        });
        return { ...prev, pages: sorted };
      });
      showNotice(`Sorted pages by ${by === 'filename' ? 'filename' : 'upload time'}.`);
    },
    [assetsById, updateProject, showNotice]
  );

  const handleRotatePages = useCallback(
    (pageIds: string[], deltaDeg: 90 | 180 | 270) => {
      const idSet = new Set(pageIds);
      updateProject((prev) => ({
        ...prev,
        pages: prev.pages.map((p) =>
          idSet.has(p.id)
            ? { ...p, rotation: ((p.rotation + deltaDeg) % 360) as 0 | 90 | 180 | 270 }
            : p
        ),
      }));
    },
    [updateProject]
  );

  const handleAddBlankPage = useCallback(() => {
    const blank: BookPage = {
      id: crypto.randomUUID(),
      label: 'Blank Page',
      role: 'blank',
      imageId: null,
      rotation: 0,
      orientationOverride: null,
      marginsOverride: null,
      fitModeOverride: null,
      customTransform: {
        xPct: 0,
        yPct: 0,
        widthPct: 100,
        heightPct: 100,
        lockAspect: true,
        zoom: 1,
      },
      backgroundOverride: null,
    };
    updateProject((prev) => {
      const nextPages = [...prev.pages];
      const insertAt = prev.pages.length > 0 ? activePageIndex + 1 : 0;
      nextPages.splice(insertAt, 0, blank);
      return { ...prev, pages: nextPages };
    });
    setActivePageIndex((idx) => (project.pages.length > 0 ? idx + 1 : 0));
  }, [activePageIndex, project.pages.length, updateProject]);

  const handleDuplicatePage = useCallback(
    (pageId: string) => {
      updateProject((prev) => {
        const idx = prev.pages.findIndex((p) => p.id === pageId);
        if (idx === -1) return prev;
        const orig = prev.pages[idx];
        const copy: BookPage = {
          ...orig,
          id: crypto.randomUUID(),
          label: `${orig.label} (Copy)`,
          role: orig.role === 'front_cover' || orig.role === 'back_cover' ? 'interior' : orig.role,
        };
        const nextPages = [...prev.pages];
        nextPages.splice(idx + 1, 0, copy);
        return { ...prev, pages: nextPages };
      });
    },
    [updateProject]
  );

  const handleSetPageRole = useCallback(
    (pageId: string, role: BookPage['role']) => {
      updateProject((prev) => {
        const nextPages = prev.pages.map((p) => {
          if (p.id === pageId) return { ...p, role };
          // Only one front cover / back cover at a time
          if ((role === 'front_cover' || role === 'back_cover') && p.role === role) {
            return { ...p, role: 'interior' as const };
          }
          return p;
        });

        // Move front_cover to index 0 or back_cover to end for convenience
        if (role === 'front_cover') {
          const idx = nextPages.findIndex((p) => p.id === pageId);
          if (idx > 0) {
            const [item] = nextPages.splice(idx, 1);
            nextPages.unshift(item);
            setActivePageIndex(0);
          }
        } else if (role === 'back_cover') {
          const idx = nextPages.findIndex((p) => p.id === pageId);
          if (idx !== -1 && idx < nextPages.length - 1) {
            const [item] = nextPages.splice(idx, 1);
            nextPages.push(item);
            setActivePageIndex(nextPages.length - 1);
          }
        }

        return { ...prev, pages: nextPages };
      });
    },
    [updateProject]
  );

  const handleBatchResize = useCallback(
    async ({
      scope,
      targetWidthPx,
      targetHeightPx,
      fit,
    }: {
      scope: 'all' | 'selected';
      targetWidthPx: number;
      targetHeightPx: number;
      fit: 'contain' | 'cover' | 'fill';
    }) => {
      const targetPages =
        scope === 'selected' && selectedPageIds.size > 0
          ? project.pages.filter((p) => selectedPageIds.has(p.id) && p.imageId)
          : project.pages.filter((p) => p.imageId);
      const imageIds = Array.from(new Set(targetPages.map((p) => p.imageId!)));
      if (imageIds.length === 0) return;

      setIsResizingBatch(true);
      try {
        const resp = await fetch('/api/batch-resize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageIds, targetWidthPx, targetHeightPx, fit }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Batch resize failed');
        const resizedMap = data.resizedMap as Record<string, UploadedImageAsset>;

        setAssetsById((prev) => {
          const next = { ...prev };
          Object.values(resizedMap).forEach((a) => {
            next[a.id] = a;
          });
          return next;
        });

        updateProject((prev) => ({
          ...prev,
          pages: prev.pages.map((p) =>
            p.imageId && resizedMap[p.imageId] ? { ...p, imageId: resizedMap[p.imageId].id } : p
          ),
        }));

        setShowBatchResizeModal(false);
        showNotice(`Batch resized ${Object.keys(resizedMap).length} image(s) to ${targetWidthPx}×${targetHeightPx} px.`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Batch resize failed', 'error');
      } finally {
        setIsResizingBatch(false);
      }
    },
    [project.pages, selectedPageIds, updateProject, showNotice]
  );

  const handleFixValidationIssue = useCallback(
    (issue: ValidationIssue) => {
      if (issue.fixAction === 'fix_paper') {
        updateProject((prev) => ({
          ...prev,
          paper: { ...DEFAULT_BOOK_PROJECT.paper },
        }));
      } else if (issue.fixAction === 'fix_margins' && issue.pageIndex !== null) {
        const vals = getMarginPresetValues('narrow', project.margins.unit);
        const targetId = project.pages[issue.pageIndex]?.id;
        updateProject((prev) => ({
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === targetId
              ? { ...p, marginsOverride: { preset: 'narrow', ...vals, unit: prev.margins.unit } }
              : p
          ),
        }));
      } else if (issue.fixAction === 'switch_fit' && issue.pageIndex !== null) {
        const targetId = project.pages[issue.pageIndex]?.id;
        updateProject((prev) => ({
          ...prev,
          pages: prev.pages.map((p) => (p.id === targetId ? { ...p, fitModeOverride: 'fit' } : p)),
        }));
      } else if (
        (issue.fixAction === 'deduplicate' ||
          issue.fixAction === 'remove_missing' ||
          issue.fixAction === 'remove_empty') &&
        issue.pageIndex !== null
      ) {
        const targetId = project.pages[issue.pageIndex]?.id;
        if (targetId) handleRemovePage(targetId);
      }
    },
    [project.margins.unit, project.pages, updateProject, handleRemovePage]
  );

  const handleDownloadPagePng = useCallback(
    async (pageIndex: number) => {
      try {
        const resp = await fetch('/api/render-page', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project, pageIndex }),
        });
        if (!resp.ok) throw new Error('Failed to render page PNG');
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const label = project.pages[pageIndex]?.label || `page_${pageIndex + 1}`;
        a.href = url;
        a.download = `${label.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
        a.click();
        URL.revokeObjectURL(url);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Page PNG download failed', 'error');
      }
    },
    [project, showNotice]
  );

  const generatePdfRequest = useCallback(
    async (previewInline: boolean) => {
      if (project.pages.length === 0) return;
      setIsGeneratingPdf(true);
      try {
        const resp = await fetch('/api/generate-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project, previewInline }),
        });
        if (!resp.ok) {
          const errJson = await resp.json().catch(() => ({ error: 'PDF generation failed' }));
          throw new Error(errJson.error || 'PDF generation failed');
        }
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        if (previewInline) {
          setPdfPreviewUrl((old) => {
            if (old) URL.revokeObjectURL(old);
            return url;
          });
        } else {
          const a = document.createElement('a');
          const cleanName = (project.exportSettings.filename || 'bookcraft-publication').replace(
            /\.pdf$/i,
            ''
          );
          a.href = url;
          a.download = `${cleanName}.pdf`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          showNotice(`Exported ${cleanName}.pdf`);
        }
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'PDF export failed', 'error');
      } finally {
        setIsGeneratingPdf(false);
      }
    },
    [project, showNotice]
  );

  const handleExportProjectJson = useCallback(() => {
    const payload = JSON.stringify({ project, assetsById }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(project.exportSettings.filename || 'bookcraft-project').replace(/[^a-zA-Z0-9_-]/g, '_')}.bookcraft.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Saved project configuration file.');
  }, [project, assetsById, showNotice]);

  const handleImportProjectJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const importedProject = (parsed.project || parsed) as BookProjectState;
          if (!importedProject || typeof importedProject !== 'object' || !importedProject.paper) {
            throw new Error('Invalid BOOKCRAFT project file.');
          }
          if (parsed.assetsById) {
            setAssetsById((prev) => ({ ...parsed.assetsById, ...prev }));
          }
          updateProject((prev) => ({
            ...DEFAULT_BOOK_PROJECT,
            ...importedProject,
            pages: Array.isArray(importedProject.pages)
              ? importedProject.pages
              : prev.pages,
          }));
          showNotice('Imported project settings.');
        } catch (err) {
          showNotice(err instanceof Error ? err.message : 'Invalid project JSON file', 'error');
        }
      };
      reader.readAsText(file);
    },
    [updateProject, showNotice]
  );

  const handleResetSettings = useCallback(() => {
    updateProject((prev) => ({
      ...DEFAULT_BOOK_PROJECT,
      pages: prev.pages.map((p) => ({
        ...p,
        orientationOverride: null,
        marginsOverride: null,
        fitModeOverride: null,
        backgroundOverride: null,
        rotation: 0,
      })),
    }));
    showNotice('Reset formatting settings to defaults (kept uploaded pages).');
  }, [updateProject, showNotice]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleExportProjectJson();
        return;
      }

      if (isInput) return;

      if (e.key === 'ArrowLeft') {
        setActivePageIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setActivePageIndex((i) => Math.min(Math.max(0, project.pages.length - 1), i + 1));
      } else if (e.key.toLowerCase() === 'r' && project.pages[activePageIndex]) {
        handleRotatePages([project.pages[activePageIndex].id], 90);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && project.pages[activePageIndex]) {
        handleRemovePage(project.pages[activePageIndex].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePageIndex,
    project.pages,
    handleUndo,
    handleRedo,
    handleExportProjectJson,
    handleRotatePages,
    handleRemovePage,
  ]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F6F6F4] text-[#14171A]">
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.bookcraft.json,application/json"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.[0]) handleImportProjectJson(e.target.files[0]);
          e.target.value = '';
        }}
      />

      {/* Top Bar (Clean 3-Zone Contract) */}
      <header className="h-14 px-5 bg-white border-b border-slate-200 flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <span
            className="text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            BOOKCRAFT
          </span>
        </div>

        {/* Zone 2: Studio Utilities & Project Controls */}
        <div className="flex items-center gap-4 text-xs font-medium text-slate-600 overflow-x-auto">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={historyPast.length === 0}
              onClick={handleUndo}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              disabled={historyFuture.length === 0}
              onClick={handleRedo}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 className="w-3.5 h-3.5" />
              Redo
            </button>
          </div>

          <span className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={handleExportProjectJson}
            className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save Project
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Load Project
          </button>
          <button
            type="button"
            onClick={handleResetSettings}
            className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => setShowShortcutsModal(true)}
            className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" />
            Shortcuts
          </button>
          <button
            type="button"
            onClick={() => setShowValidationModal(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border whitespace-nowrap shrink-0 cursor-pointer ${
              validation.totalErrors > 0
                ? 'border-red-200 bg-red-50 text-red-700'
                : validation.totalWarnings > 0
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {validation.totalErrors === 0 && validation.totalWarnings === 0 ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            <span className="tabular-nums">
              {validation.totalErrors > 0
                ? `${validation.totalErrors} Errors`
                : validation.totalWarnings > 0
                  ? `${validation.totalWarnings} Warnings`
                  : 'Validate'}
            </span>
          </button>
        </div>

        {/* Zone 3: Primary CTA */}
        <div className="shrink-0">
          <button
            type="button"
            disabled={project.pages.length === 0 || isGeneratingPdf}
            onClick={() => {
              if (validation.totalErrors > 0) {
                setShowValidationModal(true);
              } else {
                generatePdfRequest(false);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isGeneratingPdf ? 'Generating PDF...' : 'Export PDF'}
          </button>
        </div>
      </header>

      {/* Main 3-Column Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <LeftToolPanel
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          project={project}
          assetsById={assetsById}
          activePageIndex={activePageIndex}
          selectedPageIds={selectedPageIds}
          uploadProgress={uploadProgress}
          validation={validation}
          isGeneratingPdf={isGeneratingPdf}
          onUploadFiles={handleUploadFiles}
          onReplacePageImage={handleReplacePageImage}
          onRemovePage={handleRemovePage}
          onUpdateProject={updateProject}
          onSortPages={handleSortPages}
          onSelectAllPages={(select) => {
            if (select) setSelectedPageIds(new Set(project.pages.map((p) => p.id)));
            else setSelectedPageIds(new Set());
          }}
          onDeleteSelectedPages={() => {
            if (selectedPageIds.size === 0) return;
            updateProject((prev) => ({
              ...prev,
              pages: prev.pages.filter((p) => !selectedPageIds.has(p.id)),
            }));
            setSelectedPageIds(new Set());
          }}
          onRotatePages={handleRotatePages}
          onAddBlankPage={handleAddBlankPage}
          onDuplicatePage={handleDuplicatePage}
          onSetPageRole={handleSetPageRole}
          onSelectPageIndex={setActivePageIndex}
          onOpenBatchResize={() => setShowBatchResizeModal(true)}
          onOpenValidationModal={() => setShowValidationModal(true)}
          onPreviewPdf={() => generatePdfRequest(true)}
          onDownloadPdf={() => generatePdfRequest(false)}
        />

        <PageCanvasPreview
          project={project}
          assetsById={assetsById}
          activePageIndex={activePageIndex}
          comparePageIndex={comparePageIndex}
          onSelectPageIndex={setActivePageIndex}
          onChangeCompareIndex={setComparePageIndex}
          previewMode={previewMode}
          onChangePreviewMode={setPreviewMode}
          zoom={zoom}
          onChangeZoom={setZoom}
          showGuides={showGuides}
          onToggleGuides={() => setShowGuides((v) => !v)}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setIsFullscreen((v) => !v)}
          onDownloadPagePng={handleDownloadPagePng}
          onOpenUpload={() => setActiveTab('upload')}
        />

        <RightInspector
          project={project}
          assetsById={assetsById}
          activePageIndex={activePageIndex}
          onUpdatePage={(pageId, updater) =>
            updateProject((prev) => ({
              ...prev,
              pages: prev.pages.map((p) => (p.id === pageId ? updater(p) : p)),
            }))
          }
          onUpdateProject={updateProject}
          onRotatePage={(pageId, delta) => handleRotatePages([pageId], delta)}
          onDuplicatePage={handleDuplicatePage}
          onRemovePage={handleRemovePage}
          onDownloadPagePng={handleDownloadPagePng}
          onUploadBackgroundImage={handleUploadBackgroundImage}
        />
      </div>

      {/* Bottom Thumbnail Timeline */}
      <BottomTimeline
        pages={project.pages}
        assetsById={assetsById}
        activePageIndex={activePageIndex}
        selectedPageIds={selectedPageIds}
        issuesByPageIndex={issuesByPageIndex}
        onSelectPageIndex={setActivePageIndex}
        onToggleSelectPage={(pageId) =>
          setSelectedPageIds((prev) => {
            const next = new Set(prev);
            if (next.has(pageId)) next.delete(pageId);
            else next.add(pageId);
            return next;
          })
        }
        onReorderPages={handleReorderPages}
        onAddBlankPage={handleAddBlankPage}
      />

      {/* Modals */}
      <ValidationModal
        open={showValidationModal}
        report={validation}
        onClose={() => setShowValidationModal(false)}
        onJumpToPage={setActivePageIndex}
        onFixIssue={handleFixValidationIssue}
        onProceedExport={() => generatePdfRequest(false)}
      />

      <PdfPreviewModal
        pdfUrl={pdfPreviewUrl}
        filename={project.exportSettings.filename || 'bookcraft-publication'}
        onClose={() => {
          if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
          setPdfPreviewUrl(null);
        }}
        onDownload={() => generatePdfRequest(false)}
      />

      <BatchResizeModal
        open={showBatchResizeModal}
        totalPages={project.pages.filter((p) => p.imageId).length}
        selectedCount={
          project.pages.filter((p) => selectedPageIds.has(p.id) && p.imageId).length
        }
        isProcessing={isResizingBatch}
        onClose={() => setShowBatchResizeModal(false)}
        onApplyResize={handleBatchResize}
      />

      <ShortcutsModal
        open={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-44 right-6 z-50 px-4 py-2.5 rounded-lg border text-xs font-medium shadow-lg ${
            toast.kind === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
