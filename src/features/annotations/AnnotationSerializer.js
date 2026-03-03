/**
 * AnnotationSerializer — Persist annotations into PDF using pdf-lib.
 */
import { PDFDocument, rgb, degrees } from 'pdf-lib';
import { ANNOTATION_TYPES } from '@/utils/constants.js';

export class AnnotationSerializer {
  /**
   * Serialize annotations into a PDF document.
   * @param {ArrayBuffer} pdfBytes — original PDF bytes
   * @param {Map<number, import('@/features/annotations/AnnotationManager.js').Annotation[]>} annotationsByPage
   * @returns {Promise<Uint8Array>} — modified PDF bytes
   */
  static async serialize(pdfBytes, annotationsByPage) {
    const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const pages = pdfDoc.getPages();

    for (const [pageNum, annotations] of annotationsByPage) {
      const page = pages[pageNum - 1];
      if (!page) continue;

      const { width, height } = page.getSize();

      for (const annot of annotations) {
        AnnotationSerializer._drawAnnotation(page, annot, width, height);
      }
    }

    return pdfDoc.save({ useObjectStreams: false });
  }

  /**
   * Draw a single annotation onto a PDF page.
   */
  static _drawAnnotation(page, annot, pageWidth, pageHeight) {
    const color = AnnotationSerializer._hexToRgb(annot.color);
    const { data } = annot;

    switch (annot.type) {
      case ANNOTATION_TYPES.RECTANGLE: {
        const x = data.rect.x * pageWidth;
        const y = pageHeight - (data.rect.y + data.rect.h) * pageHeight; // PDF y is bottom-up
        const w = data.rect.w * pageWidth;
        const h = data.rect.h * pageHeight;
        page.drawRectangle({
          x, y, width: w, height: h,
          borderColor: color,
          borderWidth: annot.strokeWidth,
        });
        break;
      }

      case ANNOTATION_TYPES.HIGHLIGHT: {
        const x = data.rect.x * pageWidth;
        const y = pageHeight - (data.rect.y + data.rect.h) * pageHeight;
        const w = data.rect.w * pageWidth;
        const h = data.rect.h * pageHeight;
        page.drawRectangle({
          x, y, width: w, height: h,
          color,
          opacity: 0.3,
        });
        break;
      }

      case ANNOTATION_TYPES.ELLIPSE: {
        const cx = (data.rect.x + data.rect.w / 2) * pageWidth;
        const cy = pageHeight - (data.rect.y + data.rect.h / 2) * pageHeight;
        // Approximate ellipse with a circle for now (pdf-lib limitation)
        const r = Math.max(data.rect.w * pageWidth, data.rect.h * pageHeight) / 2;
        page.drawCircle({
          x: cx, y: cy, size: r,
          borderColor: color,
          borderWidth: annot.strokeWidth,
        });
        break;
      }

      case ANNOTATION_TYPES.LINE: {
        const x1 = data.start.x * pageWidth;
        const y1 = pageHeight - data.start.y * pageHeight;
        const x2 = data.end.x * pageWidth;
        const y2 = pageHeight - data.end.y * pageHeight;
        page.drawLine({
          start: { x: x1, y: y1 },
          end: { x: x2, y: y2 },
          color,
          thickness: annot.strokeWidth,
        });
        break;
      }

      case ANNOTATION_TYPES.FREEHAND: {
        if (data.points.length < 2) break;
        // Draw as a series of lines
        for (let i = 0; i < data.points.length - 1; i++) {
          const x1 = data.points[i].x * pageWidth;
          const y1 = pageHeight - data.points[i].y * pageHeight;
          const x2 = data.points[i + 1].x * pageWidth;
          const y2 = pageHeight - data.points[i + 1].y * pageHeight;
          page.drawLine({
            start: { x: x1, y: y1 },
            end: { x: x2, y: y2 },
            color,
            thickness: annot.strokeWidth,
          });
        }
        break;
      }

      case ANNOTATION_TYPES.STICKY_NOTE: {
        const x = data.position.x * pageWidth;
        const y = pageHeight - data.position.y * pageHeight;
        // Draw a small rectangle as a sticky note marker
        page.drawRectangle({
          x, y: y - 20, width: 20, height: 20,
          color,
          borderColor: rgb(0, 0, 0),
          borderWidth: 0.5,
        });
        break;
      }

      case ANNOTATION_TYPES.TEXT_BOX: {
        if (data.text) {
          const x = data.rect.x * pageWidth;
          const y = pageHeight - data.rect.y * pageHeight;
          page.drawText(data.text, {
            x,
            y: y - 12,
            size: 12,
            color,
          });
        }
        break;
      }
    }
  }

  /**
   * Convert hex color to pdf-lib RGB.
   * @param {string} hex
   * @returns {import('pdf-lib').RGB}
   */
  static _hexToRgb(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return rgb(r, g, b);
  }
}
