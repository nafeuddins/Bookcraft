import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import PDFDocument from 'pdfkit';
import sharp, { type OverlayOptions } from 'sharp';
import { createServer as createViteServer } from 'vite';
import type { BookProjectState, UploadedImageAsset } from './src/types/book.ts';
import {
  computeImagePlacementPt,
  computePageNumberText,
  getEffectiveMarginsPt,
  getOrientedPageDimensionsPt,
  getRotatedDimensions,
  toPoints,
} from './src/utils/dimensions.ts';

const PORT = 3000;
const UPLOAD_ROOT = path.resolve(os.tmpdir(), 'bookcraft_studio_uploads');
const UUID_REGEX = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ALLOWED_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.tif', '.tiff']);
const MAX_FILE_SIZE_BYTES = 60 * 1024 * 1024; // 60 MB per image
const TEMP_FILE_TTL_MS = 3 * 60 * 60 * 1000; // 3 hours

fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

function safeAssetDir(id: string): string | null {
  if (!UUID_REGEX.test(id)) return null;
  const resolved = path.resolve(UPLOAD_ROOT, id);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) return null;
  return resolved;
}

function findOriginalFile(assetDir: string): string | null {
  if (!fs.existsSync(assetDir)) return null;
  const entries = fs.readdirSync(assetDir);
  const orig = entries.find((f) => f.startsWith('original.'));
  if (!orig) return null;
  const resolved = path.resolve(assetDir, orig);
  if (!resolved.startsWith(assetDir + path.sep)) return null;
  return resolved;
}

function cleanupExpiredTempDirs(): void {
  try {
    if (!fs.existsSync(UPLOAD_ROOT)) return;
    const now = Date.now();
    for (const entry of fs.readdirSync(UPLOAD_ROOT)) {
      const dir = safeAssetDir(entry);
      if (!dir) continue;
      const stat = fs.statSync(dir);
      if (now - stat.mtimeMs > TEMP_FILE_TTL_MS) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  } catch {
    // Non-fatal cleanup error
  }
}

setInterval(cleanupExpiredTempDirs, 30 * 60 * 1000).unref();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 40,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mimeOk =
      file.mimetype.startsWith('image/') &&
      (file.mimetype.includes('png') ||
        file.mimetype.includes('jpeg') ||
        file.mimetype.includes('jpg') ||
        file.mimetype.includes('webp') ||
        file.mimetype.includes('tiff'));
    if (ALLOWED_EXTS.has(ext) || mimeOk) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file format: ${file.originalname}`));
    }
  },
});

async function processUploadedBuffer(
  buffer: Buffer,
  originalName: string,
  mimeType: string
): Promise<UploadedImageAsset> {
  const id = crypto.randomUUID();
  const assetDir = safeAssetDir(id);
  if (!assetDir) throw new Error('Failed to allocate asset directory');
  fs.mkdirSync(assetDir, { recursive: true });

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const image = sharp(buffer, { failOn: 'none' }).rotate(); // auto-orient EXIF
  const meta = await image.metadata();

  const widthPx = meta.width || 1;
  const heightPx = meta.height || 1;
  const format = (meta.format || 'png').toLowerCase();
  const densityDpi = meta.density && meta.density > 10 ? Math.round(meta.density) : 72;

  const safeExt =
    format === 'jpeg' || format === 'jpg'
      ? '.jpg'
      : format === 'webp'
        ? '.webp'
        : format === 'tiff'
          ? '.tiff'
          : '.png';

  const origPath = path.join(assetDir, `original${safeExt}`);
  fs.writeFileSync(origPath, buffer);

  // Generate browser-safe thumbnail (max 360px) and preview (max 1800px) in WebP/PNG
  const thumbPath = path.join(assetDir, 'thumb.webp');
  await sharp(buffer, { failOn: 'none' })
    .rotate()
    .resize({ width: 360, height: 360, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(thumbPath);

  const previewPath = path.join(assetDir, 'preview.webp');
  await sharp(buffer, { failOn: 'none' })
    .rotate()
    .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88 })
    .toFile(previewPath);

  return {
    id,
    originalName: path.basename(originalName || `image${safeExt}`),
    mimeType: mimeType || `image/${format}`,
    format,
    widthPx,
    heightPx,
    sizeBytes: buffer.length,
    densityDpi,
    sha256,
    uploadedAt: Date.now(),
    previewUrl: `/api/image/${id}/preview`,
    thumbUrl: `/api/image/${id}/thumb`,
  };
}

function sanitizeFilename(raw: string): string {
  const cleaned = (raw || 'bookcraft-publication')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '');
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned || 'bookcraft-publication'}.pdf`;
}

async function prepareImageBufferForPdf(
  assetDir: string,
  rotation: 0 | 90 | 180 | 270,
  project: BookProjectState,
  targetWidthPt: number,
  targetHeightPt: number
): Promise<{ buffer: Buffer; format: 'png' | 'jpeg' }> {
  const origPath = findOriginalFile(assetDir);
  if (!origPath) {
    throw new Error('Image source missing on server');
  }

  let pipeline = sharp(origPath, { failOn: 'none' }).rotate(); // apply EXIF first
  if (rotation !== 0) {
    pipeline = pipeline.rotate(rotation);
  }

  const meta = await pipeline.metadata();
  const hasAlpha = Boolean(meta.hasAlpha);
  const { quality, exportSettings } = project;

  const isCompressedPreset = exportSettings.preset === 'compressed';
  const isHighQualityPreset = exportSettings.preset === 'high_quality' || exportSettings.preset === 'print_ready';

  // Downsample only if user explicitly enabled compressBeforeEmbed AND image vastly exceeds target DPI
  const targetDpi = isCompressedPreset ? Math.min(quality.dpi, 150) : quality.dpi;
  if (quality.compressBeforeEmbed && !quality.preserveOriginal) {
    const maxW = Math.max(64, Math.ceil((targetWidthPt / 72) * targetDpi * 1.25));
    const maxH = Math.max(64, Math.ceil((targetHeightPt / 72) * targetDpi * 1.25));
    if ((meta.width || 0) > maxW * 1.35 || (meta.height || 0) > maxH * 1.35) {
      pipeline = pipeline.resize({
        width: maxW,
        height: maxH,
        fit: 'inside',
        withoutEnlargement: true,
      });
    }
  }

  // PDFKit embeds PNG and JPEG natively
  const useLosslessPng =
    (quality.lossless || quality.preserveOriginal || (hasAlpha && project.background.mode === 'transparent')) &&
    !isCompressedPreset;

  if (useLosslessPng) {
    const buf = await pipeline.png({ compressionLevel: quality.compression === 'high' ? 9 : 6 }).toBuffer();
    return { buffer: buf, format: 'png' };
  }

  let jpegQ = quality.jpegQuality || 85;
  if (isHighQualityPreset) jpegQ = Math.max(jpegQ, 92);
  if (isCompressedPreset) jpegQ = Math.min(jpegQ, 65);
  if (quality.compression === 'low' && !quality.compressBeforeEmbed) jpegQ = 95;
  if (quality.compression === 'high' && !quality.compressBeforeEmbed) jpegQ = 62;

  const buf = await pipeline
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: Math.max(15, Math.min(100, jpegQ)), mozjpeg: true })
    .toBuffer();
  return { buffer: buf, format: 'jpeg' };
}

function drawCropAndRegistrationMarks(
  doc: PDFKit.PDFDocument,
  trimX: number,
  trimY: number,
  trimW: number,
  trimH: number,
  bleedPt: number,
  cropMarks: boolean,
  regMarks: boolean
): void {
  const offset = Math.max(4, bleedPt + 2);
  const len = 10;

  doc.save();
  doc.strokeColor('#000000').lineWidth(0.4);

  if (cropMarks) {
    const corners = [
      { x: trimX, y: trimY, dx: -1, dy: -1 },
      { x: trimX + trimW, y: trimY, dx: 1, dy: -1 },
      { x: trimX, y: trimY + trimH, dx: -1, dy: 1 },
      { x: trimX + trimW, y: trimY + trimH, dx: 1, dy: 1 },
    ];
    for (const c of corners) {
      doc.moveTo(c.x + c.dx * offset, c.y).lineTo(c.x + c.dx * (offset + len), c.y).stroke();
      doc.moveTo(c.x, c.y + c.dy * offset).lineTo(c.x, c.y + c.dy * (offset + len)).stroke();
    }
  }

  if (regMarks) {
    const targets = [
      { x: trimX + trimW / 2, y: trimY - offset - 5 },
      { x: trimX + trimW / 2, y: trimY + trimH + offset + 5 },
      { x: trimX - offset - 5, y: trimY + trimH / 2 },
      { x: trimX + trimW + offset + 5, y: trimY + trimH / 2 },
    ];
    for (const t of targets) {
      doc.circle(t.x, t.y, 3.5).stroke();
      doc.moveTo(t.x - 5.5, t.y).lineTo(t.x + 5.5, t.y).stroke();
      doc.moveTo(t.x, t.y - 5.5).lineTo(t.x, t.y + 5.5).stroke();
    }
  }

  doc.restore();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Upload multiple images (including TIFF, WEBP, PNG, JPG)
  app.post('/api/upload', upload.array('images', 40), async (req, res) => {
    try {
      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        res.status(400).json({ error: 'No image files received.' });
        return;
      }

      const assets: UploadedImageAsset[] = [];
      for (const file of files) {
        const asset = await processUploadedBuffer(file.buffer, file.originalname, file.mimetype);
        assets.push(asset);
      }

      res.json({ assets });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload processing failed';
      res.status(400).json({ error: msg });
    }
  });

  // Serve cached thumbnail or preview safely
  app.get('/api/image/:id/:variant', (req, res) => {
    const { id, variant } = req.params;
    const assetDir = safeAssetDir(id);
    if (!assetDir) {
      res.status(400).json({ error: 'Invalid image identifier.' });
      return;
    }
    const fileName = variant === 'thumb' ? 'thumb.webp' : variant === 'preview' ? 'preview.webp' : null;
    if (!fileName) {
      res.status(400).json({ error: 'Invalid image variant.' });
      return;
    }
    const target = path.resolve(assetDir, fileName);
    if (!target.startsWith(assetDir + path.sep) || !fs.existsSync(target)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(target);
  });

  // Delete an uploaded image from temporary local storage
  app.delete('/api/image/:id', (req, res) => {
    const assetDir = safeAssetDir(req.params.id);
    if (!assetDir) {
      res.status(400).json({ error: 'Invalid image identifier.' });
      return;
    }
    if (fs.existsSync(assetDir)) {
      fs.rmSync(assetDir, { recursive: true, force: true });
    }
    res.json({ deleted: true });
  });

  // Batch resize images to uniform pixel dimensions
  app.post('/api/batch-resize', async (req, res) => {
    try {
      const { imageIds, targetWidthPx, targetHeightPx, fit } = req.body as {
        imageIds: string[];
        targetWidthPx: number;
        targetHeightPx: number;
        fit: 'contain' | 'cover' | 'fill';
      };

      if (!Array.isArray(imageIds) || imageIds.length === 0) {
        res.status(400).json({ error: 'No images selected for batch resize.' });
        return;
      }

      const w = Math.max(64, Math.min(8000, Math.round(Number(targetWidthPx) || 1800)));
      const h = Math.max(64, Math.min(8000, Math.round(Number(targetHeightPx) || 2400)));
      const sharpFit = fit === 'cover' ? 'cover' : fit === 'fill' ? 'fill' : 'contain';

      const updated: Record<string, UploadedImageAsset> = {};
      for (const oldId of imageIds) {
        const assetDir = safeAssetDir(oldId);
        if (!assetDir) continue;
        const origPath = findOriginalFile(assetDir);
        if (!origPath) continue;

        const resizedBuffer = await sharp(origPath, { failOn: 'none' })
          .rotate()
          .resize({
            width: w,
            height: h,
            fit: sharpFit,
            background: { r: 255, g: 255, b: 255, alpha: 1 },
          })
          .png()
          .toBuffer();

        const newAsset = await processUploadedBuffer(resizedBuffer, `resized_${oldId.slice(0, 6)}.png`, 'image/png');
        updated[oldId] = newAsset;
      }

      res.json({ resizedMap: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Batch resize failed';
      res.status(500).json({ error: msg });
    }
  });

  // Download single page as a crisp rendered PNG image
  app.post('/api/render-page', async (req, res) => {
    try {
      const { project, pageIndex } = req.body as { project: BookProjectState; pageIndex: number };
      const page = project?.pages?.[pageIndex];
      if (!page) {
        res.status(400).json({ error: 'Page not found.' });
        return;
      }

      const dims = getOrientedPageDimensionsPt(project.paper, page.orientationOverride);
      const scaleDpi = Math.min(150, project.quality.dpi);
      const pxW = Math.max(100, Math.round((dims.widthPt / 72) * scaleDpi));
      const pxH = Math.max(100, Math.round((dims.heightPt / 72) * scaleDpi));
      const ptToPx = scaleDpi / 72;

      const bg = page.backgroundOverride || project.background;
      const bgHex =
        bg.mode === 'black'
          ? '#000000'
          : bg.mode === 'custom_color'
            ? bg.color || '#FFFFFF'
            : bg.mode === 'transparent'
              ? { r: 0, g: 0, b: 0, alpha: 0 }
              : '#FFFFFF';

      const composites: OverlayOptions[] = [];

      if (bg.mode === 'custom_image' && bg.imageId) {
        const bgDir = safeAssetDir(bg.imageId);
        const bgOrig = bgDir ? findOriginalFile(bgDir) : null;
        if (bgOrig) {
          const bgBuf = await sharp(bgOrig, { failOn: 'none' }).rotate().resize(pxW, pxH, { fit: 'cover' }).png().toBuffer();
          composites.push({ input: bgBuf, top: 0, left: 0 });
        }
      }

      if (page.imageId && page.role !== 'blank') {
        const assetDir = safeAssetDir(page.imageId);
        const origPath = assetDir ? findOriginalFile(assetDir) : null;
        if (origPath) {
          const baseMeta = await sharp(origPath, { failOn: 'none' }).rotate().metadata();
          const rotDims = getRotatedDimensions(baseMeta.width || 1, baseMeta.height || 1, page.rotation);
          const marginsPt = getEffectiveMarginsPt(project.margins, page.marginsOverride, project.bleed.gutterMm, pageIndex);
          const placement = computeImagePlacementPt({
            pageWidthPt: dims.widthPt,
            pageHeightPt: dims.heightPt,
            bleedPt: 0,
            marginsPt,
            safeAreaPt: toPoints(project.bleed.safeAreaMm, 'mm'),
            fitMode: page.fitModeOverride || project.fitMode,
            imgWidthPx: rotDims.widthPx,
            imgHeightPx: rotDims.heightPx,
            dpi: project.quality.dpi,
            customTransform: page.customTransform,
          });

          const imgW = Math.max(1, Math.round(placement.widthPt * ptToPx));
          const imgH = Math.max(1, Math.round(placement.heightPt * ptToPx));
          const imgX = Math.round(placement.xPt * ptToPx);
          const imgY = Math.round(placement.yPt * ptToPx);

          let imgPipe = sharp(origPath, { failOn: 'none' }).rotate();
          if (page.rotation !== 0) imgPipe = imgPipe.rotate(page.rotation);
          const imgBuf = await imgPipe.resize(imgW, imgH, { fit: 'fill' }).png().toBuffer();

          // Render onto transparent canvas to safely handle negative offsets / clipping
          const layerBuf = await sharp({
            create: { width: pxW, height: pxH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
          })
            .composite([{ input: imgBuf, left: imgX, top: imgY }])
            .png()
            .toBuffer();

          composites.push({ input: layerBuf, top: 0, left: 0 });
        }
      }

      const pageNumText = computePageNumberText(project, pageIndex);
      if (pageNumText) {
        const pos = project.pageNumbering.position;
        const fontSizePx = Math.max(10, Math.round(project.pageNumbering.fontSizePt * ptToPx));
        const padX = Math.round(24 * ptToPx);
        const padY = Math.round(20 * ptToPx);
        const x = pos.includes('left') ? padX : pos.includes('right') ? pxW - padX : pxW / 2;
        const y = pos.startsWith('top') ? padY + fontSizePx : pxH - padY;
        const anchor = pos.includes('left') ? 'start' : pos.includes('right') ? 'end' : 'middle';
        const escaped = pageNumText.replace(/[<>&'"]/g, '');
        const svg = `<svg width="${pxW}" height="${pxH}" xmlns="http://www.w3.org/2000/svg">
          <text x="${x}" y="${y}" text-anchor="${anchor}" font-family="sans-serif" font-size="${fontSizePx}" fill="${project.pageNumbering.fontColor}">${escaped}</text>
        </svg>`;
        composites.push({ input: Buffer.from(svg), top: 0, left: 0 });
      }

      const outBuffer = await sharp({
        create: { width: pxW, height: pxH, channels: 4, background: bgHex },
      })
        .composite(composites)
        .png()
        .toBuffer();

      const safePageName = (page.label || `page_${pageIndex + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Disposition', `attachment; filename="${safePageName}.png"`);
      res.send(outBuffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Page render failed';
      res.status(500).json({ error: msg });
    }
  });

  // Generate complete PDF Book
  app.post('/api/generate-pdf', async (req, res) => {
    try {
      const { project, previewInline } = req.body as { project: BookProjectState; previewInline?: boolean };
      if (!project || !Array.isArray(project.pages) || project.pages.length === 0) {
        res.status(400).json({ error: 'Cannot generate PDF: no pages in project.' });
        return;
      }

      const { exportSettings, metadata, bleed } = project;
      const usePdfA = exportSettings.preset === 'pdf_a' && !exportSettings.passwordProtect;
      const needsEncryption =
        !usePdfA &&
        (exportSettings.passwordProtect || !exportSettings.allowCopying || !exportSettings.allowPrinting);

      const docOptions: PDFKit.PDFDocumentOptions = {
        autoFirstPage: false,
        bufferPages: false,
        compress: exportSettings.preset === 'compressed' || project.quality.compression !== 'low',
        pdfVersion: usePdfA ? '1.4' : '1.6',
      };

      if (usePdfA) {
        docOptions.subset = 'PDF/A-2b';
      }

      if (metadata.embedMetadata) {
        docOptions.info = {
          Title: metadata.title || project.projectName || 'BookCraft Publication',
          Author: metadata.author || '',
          Subject: [metadata.subtitle, metadata.subject].filter(Boolean).join(' — '),
          Keywords: metadata.keywords || '',
          Creator: 'BOOKCRAFT Studio',
          Producer: metadata.publisher || 'BOOKCRAFT PDF Engine',
        };
      }

      if (needsEncryption) {
        if (exportSettings.passwordProtect && exportSettings.userPassword) {
          docOptions.userPassword = exportSettings.userPassword;
        }
        docOptions.ownerPassword = crypto.randomBytes(16).toString('hex');
        docOptions.permissions = {
          printing: exportSettings.allowPrinting ? 'highResolution' : undefined,
          copying: exportSettings.allowCopying,
          modifying: false,
          annotating: false,
          fillingForms: false,
          contentAccessibility: true,
          documentAssembly: false,
        };
      }

      const doc = new PDFDocument(docOptions);
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));

      const pdfDone = new Promise<Buffer>((resolve, reject) => {
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
      });

      const bleedPt =
        bleed.mode === 'digital' && exportSettings.preset !== 'print_ready'
          ? 0
          : toPoints(bleed.bleedMm, 'mm');
      const showMarks = bleed.cropMarks || bleed.registrationMarks;
      const slugPt = showMarks ? 20 : 0;

      for (let i = 0; i < project.pages.length; i++) {
        const page = project.pages[i];
        const dims = getOrientedPageDimensionsPt(project.paper, page.orientationOverride);
        const mediaW = dims.widthPt + bleedPt * 2 + slugPt * 2;
        const mediaH = dims.heightPt + bleedPt * 2 + slugPt * 2;
        const trimOriginX = slugPt + bleedPt;
        const trimOriginY = slugPt + bleedPt;

        doc.addPage({
          size: [mediaW, mediaH],
          margin: 0,
        });

        // 1. Page Background (fills bleed area cleanly)
        const bg = page.backgroundOverride || project.background;
        const bgX = slugPt;
        const bgY = slugPt;
        const bgW = dims.widthPt + bleedPt * 2;
        const bgH = dims.heightPt + bleedPt * 2;

        if (bg.mode === 'white' || (bg.mode === 'transparent' && usePdfA)) {
          doc.save().rect(bgX, bgY, bgW, bgH).fill('#FFFFFF').restore();
        } else if (bg.mode === 'black') {
          doc.save().rect(bgX, bgY, bgW, bgH).fill('#000000').restore();
        } else if (bg.mode === 'custom_color') {
          doc.save().rect(bgX, bgY, bgW, bgH).fill(bg.color || '#FFFFFF').restore();
        } else if (bg.mode === 'custom_image' && bg.imageId) {
          const bgDir = safeAssetDir(bg.imageId);
          if (bgDir && findOriginalFile(bgDir)) {
            const preparedBg = await prepareImageBufferForPdf(bgDir, 0, project, bgW, bgH);
            doc.save();
            doc.rect(bgX, bgY, bgW, bgH).clip();
            doc.image(preparedBg.buffer, bgX, bgY, { width: bgW, height: bgH });
            doc.restore();
          }
        }

        // 2. Page Image Content
        if (page.imageId && page.role !== 'blank') {
          const assetDir = safeAssetDir(page.imageId);
          const origPath = assetDir ? findOriginalFile(assetDir) : null;
          if (assetDir && origPath) {
            const rawMeta = await sharp(origPath, { failOn: 'none' }).rotate().metadata();
            const rotDims = getRotatedDimensions(rawMeta.width || 1, rawMeta.height || 1, page.rotation);
            const marginsPt = getEffectiveMarginsPt(project.margins, page.marginsOverride, bleed.gutterMm, i);
            const fitMode = page.fitModeOverride || project.fitMode;

            const placement = computeImagePlacementPt({
              pageWidthPt: dims.widthPt,
              pageHeightPt: dims.heightPt,
              bleedPt,
              marginsPt,
              safeAreaPt: toPoints(bleed.safeAreaMm, 'mm'),
              fitMode,
              imgWidthPx: rotDims.widthPx,
              imgHeightPx: rotDims.heightPx,
              dpi: project.quality.dpi,
              customTransform: page.customTransform,
            });

            const prepared = await prepareImageBufferForPdf(
              assetDir,
              page.rotation,
              project,
              placement.widthPt,
              placement.heightPt
            );

            doc.save();
            if (placement.clipRectPt) {
              doc
                .rect(
                  trimOriginX + placement.clipRectPt.x,
                  trimOriginY + placement.clipRectPt.y,
                  placement.clipRectPt.width,
                  placement.clipRectPt.height
                )
                .clip();
            } else {
              // Confine to page + bleed box so custom zoom never bleeds into slug marks
              doc.rect(bgX, bgY, bgW, bgH).clip();
            }

            doc.image(prepared.buffer, trimOriginX + placement.xPt, trimOriginY + placement.yPt, {
              width: placement.widthPt,
              height: placement.heightPt,
            });
            doc.restore();
          }
        }

        // 3. Optional Print Border
        if (bleed.printBorder) {
          const marginsPt = getEffectiveMarginsPt(project.margins, page.marginsOverride, bleed.gutterMm, i);
          const borderX = trimOriginX + (marginsPt.leftPt > 0 ? marginsPt.leftPt : 12);
          const borderY = trimOriginY + (marginsPt.topPt > 0 ? marginsPt.topPt : 12);
          const borderW = dims.widthPt - (marginsPt.leftPt > 0 ? marginsPt.leftPt : 12) - (marginsPt.rightPt > 0 ? marginsPt.rightPt : 12);
          const borderH = dims.heightPt - (marginsPt.topPt > 0 ? marginsPt.topPt : 12) - (marginsPt.bottomPt > 0 ? marginsPt.bottomPt : 12);
          if (borderW > 10 && borderH > 10) {
            doc
              .save()
              .strokeColor(bleed.printBorderColor || '#1E293B')
              .lineWidth(Math.max(0.25, bleed.printBorderWidthPt || 0.75))
              .rect(borderX, borderY, borderW, borderH)
              .stroke()
              .restore();
          }
        }

        // 4. Page Numbering
        const pageNumText = computePageNumberText(project, i);
        if (pageNumText) {
          const { pageNumbering } = project;
          const fontSize = Math.max(6, Math.min(48, pageNumbering.fontSizePt || 10));
          const padX = 24;
          const padY = 18;
          const pos = pageNumbering.position;

          const textY = pos.startsWith('top') ? trimOriginY + padY : trimOriginY + dims.heightPt - padY - fontSize;
          const boxX = trimOriginX + padX;
          const boxW = Math.max(40, dims.widthPt - padX * 2);
          const align = pos.includes('left') ? 'left' : pos.includes('right') ? 'right' : 'center';

          doc
            .save()
            .font(pageNumbering.fontFamily || 'Helvetica')
            .fontSize(fontSize)
            .fillColor(pageNumbering.fontColor || '#334155')
            .text(pageNumText, boxX, textY, {
              width: boxW,
              align,
              lineBreak: false,
            })
            .restore();
        }

        // 5. Crop & Registration Marks (only when explicitly enabled)
        if (showMarks) {
          drawCropAndRegistrationMarks(
            doc,
            trimOriginX,
            trimOriginY,
            dims.widthPt,
            dims.heightPt,
            bleedPt,
            bleed.cropMarks,
            bleed.registrationMarks
          );
        }
      }

      doc.end();
      const pdfBuffer = await pdfDone;
      const filename = sanitizeFilename(exportSettings.filename || metadata.title || project.projectName);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${previewInline ? 'inline' : 'attachment'}; filename="${filename}"`
      );
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.send(pdfBuffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF generation failed';
      res.status(500).json({ error: msg });
    }
  });

  // Error handler for Multer / JSON issues
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const msg = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(400).json({ error: msg });
  });

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BOOKCRAFT Studio running on http://localhost:${PORT}`);
  });
}

startServer();
