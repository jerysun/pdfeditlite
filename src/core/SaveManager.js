/**
 * SaveManager — Save edited PDFs (annotations + form data + page changes).
 *
 * Save pipeline:
 * 1. Push form values into pdf.js AnnotationStorage
 * 2. Call pdfDocument.saveDocument() — pdf.js handles encryption natively
 * 3. If annotations exist, load the (now-decrypted) bytes with pdf-lib and draw
 * 4. Download
 */
import { PDFDocument } from 'pdf-lib';
import { EVENTS } from '@/utils/constants.js';
import { AnnotationSerializer } from '@/features/annotations/AnnotationSerializer.js';

export class SaveManager {
  /**
   * @param {import('@/utils/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this._eventBus = eventBus;
    this._isDirty = false;

    // Track modifications
    eventBus.on(EVENTS.ANNOTATION_CREATED, () => this._markDirty());
    eventBus.on(EVENTS.ANNOTATION_DELETED, () => this._markDirty());
    eventBus.on(EVENTS.FORM_FIELD_CHANGED, () => this._markDirty());
    eventBus.on(EVENTS.PAGES_REORDERED, () => this._markDirty());
    eventBus.on(EVENTS.PAGE_DELETED, () => this._markDirty());
  }

  _markDirty() {
    this._isDirty = true;
  }

  /**
   * Save the PDF with all modifications and trigger download.
   *
   * @param {import('pdfjs-dist').PDFDocumentProxy} pdfJsDoc — live pdf.js document
   * @param {string} fileName
   * @param {import('@/features/forms/FormManager.js').FormManager} formManager
   * @param {Map<number, import('@/features/annotations/AnnotationManager.js').Annotation[]>} annotations
   * @returns {Promise<Uint8Array>}
   */
  async save(pdfJsDoc, fileName, formManager, annotations) {
    // Step 1: Push form field values into pdf.js's AnnotationStorage
    if (formManager && formManager.hasFields) {
      formManager.pushValuesToAnnotationStorage(pdfJsDoc);
    }

    // Step 2: Use pdf.js to save — handles encryption/decryption natively
    let pdfBytes = await pdfJsDoc.saveDocument();

    // Step 3: If there are annotations, apply them via pdf-lib on the
    //         now-decrypted bytes (no ignoreEncryption needed!)
    if (annotations && annotations.size > 0) {
      const pdfDoc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
      const pages = pdfDoc.getPages();

      for (const [pageNum, pageAnnotations] of annotations) {
        const page = pages[pageNum - 1];
        if (!page) continue;

        const { width, height } = page.getSize();
        for (const annot of pageAnnotations) {
          AnnotationSerializer._drawAnnotation(page, annot, width, height);
        }
      }

      pdfBytes = await pdfDoc.save({ useObjectStreams: false });
    }

    // Step 4: Trigger download
    this._downloadFile(pdfBytes, fileName);

    this._isDirty = false;
    this._eventBus.emit(EVENTS.DOCUMENT_SAVED, { fileName });
    return pdfBytes;
  }

  /**
   * Download bytes as a file.
   */
  _downloadFile(bytes, fileName) {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /** @returns {boolean} */
  get isDirty() { return this._isDirty; }

  /** Reset dirty state. */
  resetDirty() { this._isDirty = false; }

  /**
   * Check for unsaved changes and optionally prompt.
   * @returns {boolean} true if safe to proceed
   */
  confirmUnsavedChanges() {
    if (!this._isDirty) return true;
    return window.confirm('You have unsaved changes. Are you sure you want to continue?');
  }
}

