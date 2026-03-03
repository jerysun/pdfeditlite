/**
 * PageManager — Merge, split, reorder, and delete PDF pages using pdf-lib.
 */
import { PDFDocument } from 'pdf-lib';
import { EVENTS } from '@/utils/constants.js';

export class PageManager {
  /**
   * @param {import('@/utils/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this._eventBus = eventBus;
  }

  /**
   * Merge multiple PDFs into one.
   * @param {ArrayBuffer[]} pdfBuffers — array of PDF ArrayBuffers
   * @returns {Promise<Uint8Array>} — merged PDF bytes
   */
  async merge(pdfBuffers) {
    const mergedDoc = await PDFDocument.create();

    for (const buffer of pdfBuffers) {
      const srcDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const pages = await mergedDoc.copyPages(srcDoc, srcDoc.getPageIndices());
      for (const page of pages) {
        mergedDoc.addPage(page);
      }
    }

    const result = await mergedDoc.save();
    this._eventBus.emit(EVENTS.PAGES_MERGED, { pageCount: mergedDoc.getPageCount() });
    return result;
  }

  /**
   * Split a PDF by extracting specific page ranges.
   * @param {ArrayBuffer} pdfBytes
   * @param {number[]} pageNumbers — 1-indexed page numbers to extract
   * @returns {Promise<Uint8Array>} — new PDF with only the specified pages
   */
  async split(pdfBytes, pageNumbers) {
    const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const newDoc = await PDFDocument.create();

    // Convert 1-indexed to 0-indexed
    const indices = pageNumbers.map((n) => n - 1).filter((i) => i >= 0 && i < srcDoc.getPageCount());
    const pages = await newDoc.copyPages(srcDoc, indices);
    for (const page of pages) {
      newDoc.addPage(page);
    }

    const result = await newDoc.save();
    this._eventBus.emit(EVENTS.PAGES_SPLIT, {
      originalPages: srcDoc.getPageCount(),
      extractedPages: newDoc.getPageCount(),
    });
    return result;
  }

  /**
   * Reorder pages in a PDF.
   * @param {ArrayBuffer} pdfBytes
   * @param {number[]} newOrder — array of 1-indexed page numbers in desired order
   * @returns {Promise<Uint8Array>}
   */
  async reorder(pdfBytes, newOrder) {
    const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const newDoc = await PDFDocument.create();

    const indices = newOrder.map((n) => n - 1);
    const pages = await newDoc.copyPages(srcDoc, indices);
    for (const page of pages) {
      newDoc.addPage(page);
    }

    const result = await newDoc.save();
    this._eventBus.emit(EVENTS.PAGES_REORDERED, { order: newOrder });
    return result;
  }

  /**
   * Delete specific pages from a PDF.
   * @param {ArrayBuffer} pdfBytes
   * @param {number[]} pageNumbers — 1-indexed page numbers to delete
   * @returns {Promise<Uint8Array>}
   */
  async deletePages(pdfBytes, pageNumbers) {
    const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const newDoc = await PDFDocument.create();
    const deleteSet = new Set(pageNumbers.map((n) => n - 1));

    const keepIndices = srcDoc.getPageIndices().filter((i) => !deleteSet.has(i));
    const pages = await newDoc.copyPages(srcDoc, keepIndices);
    for (const page of pages) {
      newDoc.addPage(page);
    }

    const result = await newDoc.save();
    this._eventBus.emit(EVENTS.PAGE_DELETED, {
      deleted: pageNumbers,
      remaining: newDoc.getPageCount(),
    });
    return result;
  }

  /**
   * Parse a page range string like "1-3, 5, 7-10" into an array of page numbers.
   * @param {string} rangeStr
   * @param {number} totalPages
   * @returns {number[]} — sorted, deduplicated 1-indexed page numbers
   */
  static parsePageRange(rangeStr, totalPages) {
    const pages = new Set();
    const parts = rangeStr.split(',').map((s) => s.trim()).filter(Boolean);

    for (const part of parts) {
      if (part.includes('-')) {
        const [start, end] = part.split('-').map((s) => parseInt(s.trim(), 10));
        if (!isNaN(start) && !isNaN(end)) {
          for (let i = Math.max(1, start); i <= Math.min(totalPages, end); i++) {
            pages.add(i);
          }
        }
      } else {
        const num = parseInt(part, 10);
        if (!isNaN(num) && num >= 1 && num <= totalPages) {
          pages.add(num);
        }
      }
    }

    return [...pages].sort((a, b) => a - b);
  }
}
