export type MeasurementUnit = 'in' | 'mm' | 'cm';

export type PaperPresetId =
  | 'letter'
  | 'legal'
  | 'tabloid'
  | 'a3'
  | 'a4'
  | 'a5'
  | 'a6'
  | 'b4'
  | 'b5'
  | 'custom';

export type PageOrientation = 'portrait' | 'landscape' | 'square';

export type ImageFitMode = 'fit' | 'fill' | 'stretch' | 'original' | 'custom';

export type MarginPreset = 'none' | 'narrow' | 'normal' | 'wide' | 'custom';

export type BackgroundMode =
  | 'white'
  | 'black'
  | 'transparent'
  | 'custom_color'
  | 'custom_image';

export type TargetDpi = 72 | 96 | 150 | 300 | 600;

export type CompressionLevel = 'low' | 'balanced' | 'high';

export type ExportPreset =
  | 'standard'
  | 'high_quality'
  | 'print_ready'
  | 'compressed'
  | 'pdf_a';

export type PageRole =
  | 'interior'
  | 'front_cover'
  | 'back_cover'
  | 'copyright'
  | 'front_matter'
  | 'blank';

export type PageNumberPosition =
  | 'top_left'
  | 'top_center'
  | 'top_right'
  | 'bottom_left'
  | 'bottom_center'
  | 'bottom_right';

export type PageNumberFormat =
  | 'numeric'
  | 'roman_lower'
  | 'roman_upper'
  | 'page_n'
  | 'n_of_total';

export type PageNumberFont = 'Helvetica' | 'Times-Roman' | 'Courier';

export interface UploadedImageAsset {
  id: string;
  originalName: string;
  mimeType: string;
  format: string;
  widthPx: number;
  heightPx: number;
  sizeBytes: number;
  densityDpi: number;
  sha256: string;
  uploadedAt: number;
  previewUrl: string;
  thumbUrl: string;
}

export interface PageMargins {
  preset: MarginPreset;
  top: number;
  bottom: number;
  left: number;
  right: number;
  unit: MeasurementUnit;
}

export interface CustomImageTransform {
  xPct: number; // Horizontal offset % relative to container (-100 to 100, 0 = centered)
  yPct: number; // Vertical offset % relative to container (-100 to 100, 0 = centered)
  widthPct: number; // Width % of drawable area (10 to 200)
  heightPct: number; // Height % of drawable area (10 to 200, or auto if lockAspect)
  lockAspect: boolean;
  zoom: number; // Multiplier 0.2 to 3.0
}

export interface BackgroundSettings {
  mode: BackgroundMode;
  color: string;
  imageId: string | null;
}

export interface BookPage {
  id: string;
  label: string;
  role: PageRole;
  imageId: string | null;
  rotation: 0 | 90 | 180 | 270;
  orientationOverride: PageOrientation | null;
  marginsOverride: PageMargins | null;
  fitModeOverride: ImageFitMode | null;
  customTransform: CustomImageTransform;
  backgroundOverride: BackgroundSettings | null;
}

export interface PaperSettings {
  preset: PaperPresetId;
  customWidth: number;
  customHeight: number;
  unit: MeasurementUnit;
  orientation: PageOrientation;
}

export interface BleedPrintSettings {
  mode: 'digital' | 'print_ready' | 'full_bleed';
  bleedPreset: '0' | '3' | '5' | 'custom';
  bleedMm: number;
  safeAreaMm: number;
  gutterMm: number;
  cropMarks: boolean;
  registrationMarks: boolean;
  printBorder: boolean;
  printBorderColor: string;
  printBorderWidthPt: number;
}

export interface QualityCompressionSettings {
  dpi: TargetDpi;
  compression: CompressionLevel;
  jpegQuality: number;
  compressBeforeEmbed: boolean;
  preserveOriginal: boolean;
  lossless: boolean;
}

export interface BookMetadata {
  title: string;
  subtitle: string;
  author: string;
  publisher: string;
  copyright: string;
  edition: string;
  publicationYear: string;
  language: string;
  subject: string;
  keywords: string;
  embedMetadata: boolean;
}

export interface PageNumberingSettings {
  enabled: boolean;
  position: PageNumberPosition;
  fontFamily: PageNumberFont;
  fontSizePt: number;
  fontColor: string;
  format: PageNumberFormat;
  startNumber: number;
  skipCover: boolean;
  skipCopyright: boolean;
  frontMatterSeparate: boolean;
  frontMatterFormat: 'roman_lower' | 'roman_upper' | 'numeric';
}

export interface ExportSettings {
  preset: ExportPreset;
  filename: string;
  passwordProtect: boolean;
  userPassword: string;
  allowCopying: boolean;
  allowPrinting: boolean;
}

export interface BookProjectState {
  version: 1;
  projectName: string;
  paper: PaperSettings;
  fitMode: ImageFitMode;
  margins: PageMargins;
  bleed: BleedPrintSettings;
  background: BackgroundSettings;
  quality: QualityCompressionSettings;
  metadata: BookMetadata;
  pageNumbering: PageNumberingSettings;
  exportSettings: ExportSettings;
  pages: BookPage[];
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  code: string;
  pageIndex: number | null;
  pageLabel: string | null;
  message: string;
  fixAction?: 'remove_missing' | 'fix_margins' | 'switch_fit' | 'deduplicate' | 'remove_empty' | 'fix_paper';
  fixLabel?: string;
}

export interface ValidationReport {
  totalImages: number;
  totalPages: number;
  totalWarnings: number;
  totalErrors: number;
  estimatedSizeBytes: number;
  issues: ValidationIssue[];
}
