import type {
  BookPage,
  BookProjectState,
  ImageFitMode,
  MarginPreset,
  MeasurementUnit,
  PageMargins,
  PageNumberFormat,
  PageOrientation,
  PaperPresetId,
  PaperSettings,
  UploadedImageAsset,
  ValidationIssue,
  ValidationReport,
} from '../types/book.ts';

export interface PaperPresetDef {
  id: PaperPresetId;
  label: string;
  group: 'US' | 'International' | 'Custom';
  width: number;
  height: number;
  unit: MeasurementUnit;
}

export const PAPER_PRESETS: PaperPresetDef[] = [
  { id: 'letter', label: 'US Letter (8.5 × 11 in)', group: 'US', width: 8.5, height: 11, unit: 'in' },
  { id: 'legal', label: 'US Legal (8.5 × 14 in)', group: 'US', width: 8.5, height: 14, unit: 'in' },
  { id: 'tabloid', label: 'US Tabloid (11 × 17 in)', group: 'US', width: 11, height: 17, unit: 'in' },
  { id: 'a3', label: 'A3 (297 × 420 mm)', group: 'International', width: 297, height: 420, unit: 'mm' },
  { id: 'a4', label: 'A4 (210 × 297 mm)', group: 'International', width: 210, height: 297, unit: 'mm' },
  { id: 'a5', label: 'A5 (148 × 210 mm)', group: 'International', width: 148, height: 210, unit: 'mm' },
  { id: 'a6', label: 'A6 (105 × 148 mm)', group: 'International', width: 105, height: 148, unit: 'mm' },
  { id: 'b4', label: 'B4 (250 × 353 mm)', group: 'International', width: 250, height: 353, unit: 'mm' },
  { id: 'b5', label: 'B5 (176 × 250 mm)', group: 'International', width: 176, height: 250, unit: 'mm' },
  { id: 'custom', label: 'Custom Size', group: 'Custom', width: 8.5, height: 8.5, unit: 'in' },
];

export function toPoints(value: number, unit: MeasurementUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  switch (unit) {
    case 'in':
      return value * 72;
    case 'mm':
      return (value / 25.4) * 72;
    case 'cm':
      return (value / 2.54) * 72;
  }
}

export function fromPoints(points: number, unit: MeasurementUnit): number {
  switch (unit) {
    case 'in':
      return points / 72;
    case 'mm':
      return (points / 72) * 25.4;
    case 'cm':
      return (points / 72) * 2.54;
  }
}

export function formatMeasurement(points: number, unit: MeasurementUnit): string {
  const val = fromPoints(points, unit);
  return `${val.toFixed(unit === 'mm' ? 1 : 2)} ${unit}`;
}

export function getOrientedPageDimensionsPt(
  paper: PaperSettings,
  orientationOverride?: PageOrientation | null
): { widthPt: number; heightPt: number; orientation: PageOrientation } {
  const preset = PAPER_PRESETS.find((p) => p.id === paper.preset);
  let rawW = preset && paper.preset !== 'custom' ? toPoints(preset.width, preset.unit) : toPoints(paper.customWidth, paper.unit);
  let rawH = preset && paper.preset !== 'custom' ? toPoints(preset.height, preset.unit) : toPoints(paper.customHeight, paper.unit);

  if (rawW <= 0) rawW = toPoints(210, 'mm');
  if (rawH <= 0) rawH = toPoints(297, 'mm');

  const orientation = orientationOverride || paper.orientation;
  const minSide = Math.min(rawW, rawH);
  const maxSide = Math.max(rawW, rawH);

  if (orientation === 'portrait') {
    return { widthPt: minSide, heightPt: maxSide, orientation };
  }
  if (orientation === 'landscape') {
    return { widthPt: maxSide, heightPt: minSide, orientation };
  }
  // Square
  return { widthPt: minSide, heightPt: minSide, orientation: 'square' };
}

export function getMarginPresetValues(preset: MarginPreset, unit: MeasurementUnit): { top: number; bottom: number; left: number; right: number } {
  // Base preset values defined in inches
  const mapIn: Record<Exclude<MarginPreset, 'custom'>, number> = {
    none: 0,
    narrow: 0.25,
    normal: 0.5,
    wide: 1.0,
  };
  const inches = preset === 'custom' ? 0.5 : mapIn[preset];
  const pt = toPoints(inches, 'in');
  const converted = Number(fromPoints(pt, unit).toFixed(unit === 'mm' ? 1 : 2));
  return { top: converted, bottom: converted, left: converted, right: converted };
}

export function getEffectiveMarginsPt(
  globalMargins: PageMargins,
  pageOverride: PageMargins | null,
  gutterMm: number,
  pageIndex: number
): { topPt: number; bottomPt: number; leftPt: number; rightPt: number } {
  const m = pageOverride || globalMargins;
  const gutterPt = toPoints(gutterMm, 'mm');
  // Apply gutter to inside margin (left on odd/recto pages, right on even/verso pages; if index 0 = cover/recto, left)
  const isLeftBoundPage = pageIndex % 2 === 0;
  return {
    topPt: toPoints(m.top, m.unit),
    bottomPt: toPoints(m.bottom, m.unit),
    leftPt: toPoints(m.left, m.unit) + (isLeftBoundPage ? gutterPt : 0),
    rightPt: toPoints(m.right, m.unit) + (!isLeftBoundPage ? gutterPt : 0),
  };
}

export function getRotatedDimensions(
  widthPx: number,
  heightPx: number,
  rotation: 0 | 90 | 180 | 270
): { widthPx: number; heightPx: number } {
  if (rotation === 90 || rotation === 270) {
    return { widthPx: heightPx, heightPx: widthPx };
  }
  return { widthPx, heightPx };
}

export interface ComputedImageRect {
  xPt: number;
  yPt: number;
  widthPt: number;
  heightPt: number;
  clipRectPt: { x: number; y: number; width: number; height: number } | null;
  exceedsSafeArea: boolean;
  exceedsPage: boolean;
}

export function computeImagePlacementPt(params: {
  pageWidthPt: number;
  pageHeightPt: number;
  bleedPt: number;
  marginsPt: { topPt: number; bottomPt: number; leftPt: number; rightPt: number };
  safeAreaPt: number;
  fitMode: ImageFitMode;
  imgWidthPx: number;
  imgHeightPx: number;
  dpi: number;
  customTransform: BookPage['customTransform'];
}): ComputedImageRect {
  const {
    pageWidthPt,
    pageHeightPt,
    bleedPt,
    marginsPt,
    safeAreaPt,
    fitMode,
    imgWidthPx,
    imgHeightPx,
    dpi,
    customTransform,
  } = params;

  const contentX = marginsPt.leftPt;
  const contentY = marginsPt.topPt;
  const contentW = Math.max(10, pageWidthPt - marginsPt.leftPt - marginsPt.rightPt);
  const contentH = Math.max(10, pageHeightPt - marginsPt.topPt - marginsPt.bottomPt);

  const safeImgW = Math.max(1, imgWidthPx);
  const safeImgH = Math.max(1, imgHeightPx);
  const imgAspect = safeImgW / safeImgH;

  let drawX = contentX;
  let drawY = contentY;
  let drawW = contentW;
  let drawH = contentH;
  let clipRectPt: ComputedImageRect['clipRectPt'] = null;

  if (fitMode === 'fit') {
    const boxAspect = contentW / contentH;
    if (imgAspect > boxAspect) {
      drawW = contentW;
      drawH = contentW / imgAspect;
      drawX = contentX;
      drawY = contentY + (contentH - drawH) / 2;
    } else {
      drawH = contentH;
      drawW = contentH * imgAspect;
      drawX = contentX + (contentW - drawW) / 2;
      drawY = contentY;
    }
  } else if (fitMode === 'fill') {
    // Fill target box (full bleed if bleedPt > 0 and no margins, otherwise content box)
    const targetX = marginsPt.leftPt === 0 && bleedPt > 0 ? -bleedPt : contentX;
    const targetY = marginsPt.topPt === 0 && bleedPt > 0 ? -bleedPt : contentY;
    const targetW =
      (marginsPt.leftPt === 0 && bleedPt > 0 ? pageWidthPt + bleedPt * 2 : pageWidthPt - marginsPt.leftPt - marginsPt.rightPt);
    const targetH =
      (marginsPt.topPt === 0 && bleedPt > 0 ? pageHeightPt + bleedPt * 2 : pageHeightPt - marginsPt.topPt - marginsPt.bottomPt);

    const boxAspect = targetW / targetH;
    if (imgAspect > boxAspect) {
      drawH = targetH;
      drawW = targetH * imgAspect;
      drawX = targetX - (drawW - targetW) / 2;
      drawY = targetY;
    } else {
      drawW = targetW;
      drawH = targetW / imgAspect;
      drawX = targetX;
      drawY = targetY - (drawH - targetH) / 2;
    }
    clipRectPt = { x: targetX, y: targetY, width: targetW, height: targetH };
  } else if (fitMode === 'stretch') {
    drawX = contentX;
    drawY = contentY;
    drawW = contentW;
    drawH = contentH;
  } else if (fitMode === 'original') {
    const inchesW = safeImgW / dpi;
    const inchesH = safeImgH / dpi;
    drawW = inchesW * 72;
    drawH = inchesH * 72;
    drawX = contentX + (contentW - drawW) / 2;
    drawY = contentY + (contentH - drawH) / 2;
  } else if (fitMode === 'custom') {
    const baseW = (contentW * customTransform.widthPct) / 100;
    const baseH = customTransform.lockAspect
      ? baseW / imgAspect
      : (contentH * customTransform.heightPct) / 100;
    drawW = baseW * customTransform.zoom;
    drawH = baseH * customTransform.zoom;
    const centerX = contentX + contentW / 2 + (contentW * customTransform.xPct) / 100;
    const centerY = contentY + contentH / 2 + (contentH * customTransform.yPct) / 100;
    drawX = centerX - drawW / 2;
    drawY = centerY - drawH / 2;
  }

  const exceedsPage =
    fitMode !== 'fill' &&
    (drawX < -0.5 || drawY < -0.5 || drawX + drawW > pageWidthPt + 0.5 || drawY + drawH > pageHeightPt + 0.5);

  const safeInset = safeAreaPt;
  const exceedsSafeArea =
    fitMode !== 'fill' &&
    safeInset > 0 &&
    (drawX < safeInset - 0.5 ||
      drawY < safeInset - 0.5 ||
      drawX + drawW > pageWidthPt - safeInset + 0.5 ||
      drawY + drawH > pageHeightPt - safeInset + 0.5);

  return {
    xPt: drawX,
    yPt: drawY,
    widthPt: drawW,
    heightPt: drawH,
    clipRectPt,
    exceedsSafeArea,
    exceedsPage,
  };
}

export function toRoman(num: number, upper = false): string {
  if (num <= 0) return String(num);
  const numerals: [number, string][] = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let n = Math.floor(num);
  let out = '';
  for (const [val, sym] of numerals) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return upper ? out.toUpperCase() : out;
}

export function computePageNumberText(
  project: BookProjectState,
  pageIndex: number
): string | null {
  const { pageNumbering, pages } = project;
  if (!pageNumbering.enabled) return null;

  const page = pages[pageIndex];
  if (!page) return null;

  if (pageNumbering.skipCover && (page.role === 'front_cover' || page.role === 'back_cover')) {
    return null;
  }
  if (pageNumbering.skipCopyright && page.role === 'copyright') {
    return null;
  }

  // Count numbered pages up to pageIndex
  let frontMatterCount = 0;
  let bodyCount = 0;
  let totalBodyPages = 0;

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const skipped =
      (pageNumbering.skipCover && (p.role === 'front_cover' || p.role === 'back_cover')) ||
      (pageNumbering.skipCopyright && p.role === 'copyright');
    if (skipped) continue;
    if (pageNumbering.frontMatterSeparate && p.role === 'front_matter') {
      if (i <= pageIndex) frontMatterCount++;
    } else {
      totalBodyPages++;
      if (i <= pageIndex) bodyCount++;
    }
  }

  if (pageNumbering.frontMatterSeparate && page.role === 'front_matter') {
    const fmNum = frontMatterCount;
    if (pageNumbering.frontMatterFormat === 'roman_lower') return toRoman(fmNum, false);
    if (pageNumbering.frontMatterFormat === 'roman_upper') return toRoman(fmNum, true);
    return String(fmNum);
  }

  const displayNum = pageNumbering.startNumber + bodyCount - 1;
  const format: PageNumberFormat = pageNumbering.format;
  switch (format) {
    case 'roman_lower':
      return toRoman(displayNum, false);
    case 'roman_upper':
      return toRoman(displayNum, true);
    case 'page_n':
      return `Page ${displayNum}`;
    case 'n_of_total':
      return `${displayNum} / ${pageNumbering.startNumber + totalBodyPages - 1}`;
    case 'numeric':
    default:
      return String(displayNum);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimatePdfSizeBytes(
  project: BookProjectState,
  assetsById: Record<string, UploadedImageAsset>
): number {
  const { quality, pages } = project;
  let total = 24 * 1024; // PDF header + font + metadata overhead

  const compressionFactor =
    quality.preserveOriginal || quality.lossless
      ? 0.95
      : quality.compression === 'low'
        ? 0.72
        : quality.compression === 'balanced'
          ? 0.42
          : 0.22;

  const qualityMultiplier = quality.compressBeforeEmbed ? Math.max(0.15, quality.jpegQuality / 100) : 0.85;

  for (const page of pages) {
    if (!page.imageId) {
      total += 1500;
      continue;
    }
    const asset = assetsById[page.imageId];
    if (!asset) continue;
    if (quality.preserveOriginal) {
      total += asset.sizeBytes;
    } else {
      const est = Math.round(asset.sizeBytes * compressionFactor * qualityMultiplier);
      total += Math.max(12 * 1024, est);
    }
  }
  return total;
}

export function validateBookProject(
  project: BookProjectState,
  assetsById: Record<string, UploadedImageAsset>
): ValidationReport {
  const issues: ValidationIssue[] = [];
  const seenHashes = new Map<string, number>();

  const baseDims = getOrientedPageDimensionsPt(project.paper);
  if (baseDims.widthPt < 36 || baseDims.heightPt < 36 || baseDims.widthPt > 14400 || baseDims.heightPt > 14400) {
    issues.push({
      id: 'invalid-paper-dims',
      severity: 'error',
      code: 'INVALID_PAPER_DIMENSIONS',
      pageIndex: null,
      pageLabel: null,
      message: 'Paper dimensions must be between 0.5 in (12.7 mm) and 200 in.',
      fixAction: 'fix_paper',
      fixLabel: 'Reset to US Letter',
    });
  }

  let totalImages = 0;

  project.pages.forEach((page, index) => {
    const dims = getOrientedPageDimensionsPt(project.paper, page.orientationOverride);
    const marginsPt = getEffectiveMarginsPt(project.margins, page.marginsOverride, project.bleed.gutterMm, index);
    const drawableW = dims.widthPt - marginsPt.leftPt - marginsPt.rightPt;
    const drawableH = dims.heightPt - marginsPt.topPt - marginsPt.bottomPt;

    if (drawableW < 24 || drawableH < 24) {
      issues.push({
        id: `margins-too-large-${page.id}`,
        severity: 'error',
        code: 'MARGINS_EXCEED_PAGE',
        pageIndex: index,
        pageLabel: page.label,
        message: `Page ${index + 1} (${page.label}) margins leave less than 0.33 in of printable area.`,
        fixAction: 'fix_margins',
        fixLabel: 'Apply Narrow Margins',
      });
    }

    if (page.role === 'blank' || !page.imageId) {
      if (page.role !== 'blank' && !page.imageId) {
        issues.push({
          id: `missing-img-${page.id}`,
          severity: 'error',
          code: 'MISSING_IMAGE',
          pageIndex: index,
          pageLabel: page.label,
          message: `Page ${index + 1} (${page.label}) is missing its image source.`,
          fixAction: 'remove_missing',
          fixLabel: 'Remove Broken Page',
        });
      } else {
        issues.push({
          id: `empty-page-${page.id}`,
          severity: 'warning',
          code: 'EMPTY_PAGE',
          pageIndex: index,
          pageLabel: page.label,
          message: `Page ${index + 1} (${page.label}) is an intentional blank page.`,
          fixAction: 'remove_empty',
          fixLabel: 'Delete Blank Page',
        });
      }
      return;
    }

    const asset = assetsById[page.imageId];
    if (!asset) {
      issues.push({
        id: `missing-asset-${page.id}`,
        severity: 'error',
        code: 'MISSING_IMAGE',
        pageIndex: index,
        pageLabel: page.label,
        message: `Page ${index + 1} (${page.label}) references an image that is no longer available.`,
        fixAction: 'remove_missing',
        fixLabel: 'Remove Page',
      });
      return;
    }

    totalImages++;

    // Duplicate detection
    const firstSeenIndex = seenHashes.get(asset.sha256);
    if (firstSeenIndex !== undefined) {
      issues.push({
        id: `duplicate-${page.id}`,
        severity: 'warning',
        code: 'DUPLICATE_IMAGE',
        pageIndex: index,
        pageLabel: page.label,
        message: `Page ${index + 1} (${page.label}) uses the exact same image as Page ${firstSeenIndex + 1}.`,
        fixAction: 'deduplicate',
        fixLabel: 'Remove Duplicate',
      });
    } else {
      seenHashes.set(asset.sha256, index);
    }

    const rot = getRotatedDimensions(asset.widthPx, asset.heightPx, page.rotation);
    const fitMode = page.fitModeOverride || project.fitMode;
    const bleedPt = project.bleed.mode === 'digital' ? 0 : toPoints(project.bleed.bleedMm, 'mm');
    const safeAreaPt = toPoints(project.bleed.safeAreaMm, 'mm');

    const placement = computeImagePlacementPt({
      pageWidthPt: dims.widthPt,
      pageHeightPt: dims.heightPt,
      bleedPt,
      marginsPt,
      safeAreaPt,
      fitMode,
      imgWidthPx: rot.widthPx,
      imgHeightPx: rot.heightPx,
      dpi: project.quality.dpi,
      customTransform: page.customTransform,
    });

    // Check effective DPI
    const placedWidthIn = placement.widthPt / 72;
    const placedHeightIn = placement.heightPt / 72;
    const actualDpiX = placedWidthIn > 0 ? rot.widthPx / placedWidthIn : 999;
    const actualDpiY = placedHeightIn > 0 ? rot.heightPx / placedHeightIn : 999;
    const effectiveDpi = Math.min(actualDpiX, actualDpiY);

    if (effectiveDpi < project.quality.dpi * 0.7) {
      issues.push({
        id: `low-res-${page.id}`,
        severity: 'warning',
        code: 'LOW_RESOLUTION',
        pageIndex: index,
        pageLabel: page.label,
        message: `Page ${index + 1} (${page.label}) effective resolution is ${Math.round(effectiveDpi)} DPI, below your ${project.quality.dpi} DPI target.`,
      });
    }

    // Orientation mismatch check (only if page isn't square and image aspect strongly disagrees with page aspect)
    const pageIsLandscape = dims.widthPt > dims.heightPt * 1.05;
    const pageIsPortrait = dims.heightPt > dims.widthPt * 1.05;
    const imgIsLandscape = rot.widthPx > rot.heightPx * 1.15;
    const imgIsPortrait = rot.heightPx > rot.widthPx * 1.15;
    if ((pageIsLandscape && imgIsPortrait) || (pageIsPortrait && imgIsLandscape)) {
      issues.push({
        id: `orient-mismatch-${page.id}`,
        severity: 'warning',
        code: 'ORIENTATION_MISMATCH',
        pageIndex: index,
        pageLabel: page.label,
        message: `Page ${index + 1} (${page.label}) image orientation (${imgIsLandscape ? 'Landscape' : 'Portrait'}) differs from page orientation (${pageIsLandscape ? 'Landscape' : 'Portrait'}).`,
      });
    }

    // Stretch distortion warning
    if (fitMode === 'stretch') {
      const boxAspect = drawableW / drawableH;
      const imgAspect = rot.widthPx / rot.heightPx;
      if (Math.abs(boxAspect - imgAspect) / imgAspect > 0.08) {
        issues.push({
          id: `stretch-${page.id}`,
          severity: 'warning',
          code: 'ASPECT_DISTORTION',
          pageIndex: index,
          pageLabel: page.label,
          message: `Page ${index + 1} (${page.label}) uses Stretch mode, which distorts the image aspect ratio.`,
          fixAction: 'switch_fit',
          fixLabel: 'Switch to Fit to Page',
        });
      }
    }

    if (placement.exceedsPage) {
      issues.push({
        id: `exceeds-page-${page.id}`,
        severity: 'warning',
        code: 'EXCEEDS_PAGE_BOUNDARY',
        pageIndex: index,
        pageLabel: page.label,
        message: `Page ${index + 1} (${page.label}) image extends beyond the trim edge.`,
      });
    } else if (placement.exceedsSafeArea && project.bleed.mode !== 'digital') {
      issues.push({
        id: `safe-area-${page.id}`,
        severity: 'warning',
        code: 'OUTSIDE_SAFE_AREA',
        pageIndex: index,
        pageLabel: page.label,
        message: `Page ${index + 1} (${page.label}) image extends into the ${project.bleed.safeAreaMm} mm print safe margin.`,
      });
    }
  });

  const totalWarnings = issues.filter((i) => i.severity === 'warning').length;
  const totalErrors = issues.filter((i) => i.severity === 'error').length;

  return {
    totalImages,
    totalPages: project.pages.length,
    totalWarnings,
    totalErrors,
    estimatedSizeBytes: estimatePdfSizeBytes(project, assetsById),
    issues,
  };
}
