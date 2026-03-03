/**
 * PDFViewerEngine — Core PDF rendering engine wrapping pdf.js
 * Handles document loading, page rendering with virtual scrolling, zoom, and navigation.
 */
import * as pdfjsLib from 'pdfjs-dist';
import {
  ZOOM_DEFAULT, ZOOM_MIN, ZOOM_MAX, ZOOM_STEP,
  ZOOM_FIT_WIDTH, ZOOM_FIT_PAGE, PAGE_BUFFER, EVENTS,
} from '@/utils/constants.js';

// Set up pdf.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.mjs',
  import.meta.url,
).toString();

export class PDFViewerEngine {
  /**
   * @param {import('@/utils/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this._eventBus = eventBus;
    /** @type {import('pdfjs-dist').PDFDocumentProxy | null} */
    this._pdfDoc = null;
    this._currentPage = 1;
    this._totalPages = 0;
    this._scale = ZOOM_DEFAULT;
    this._scaleMode = null; // 'fit-width' | 'fit-page' | null (explicit)
    this._pageCanvases = new Map(); // pageNum -> canvas element
    this._renderTasks = new Map(); // pageNum -> RenderTask
    this._pageDimensions = []; // [{width, height}] per page (at scale 1)
    this._viewerContainer = null;
    this._viewerPages = null;
    this._intersectionObserver = null;
    this._visiblePages = new Set();
    this._renderedPages = new Set();
    this._fileName = '';
    this._arrayBuffer = null; // keep raw bytes for pdf-lib
  }

  /**
   * Initialize the viewer with DOM containers.
   */
  init(viewerContainer, viewerPages) {
    this._viewerContainer = viewerContainer;
    this._viewerPages = viewerPages;

    // Track which pages are visible via IntersectionObserver
    this._intersectionObserver = new IntersectionObserver(
      (entries) => this._onIntersection(entries),
      { root: viewerContainer, rootMargin: '200% 0px' },
    );

    // Re-render on scroll stop (debounced)
    this._scrollTimeout = null;
    viewerContainer.addEventListener('scroll', () => {
      clearTimeout(this._scrollTimeout);
      this._scrollTimeout = setTimeout(() => this._updateCurrentPage(), 100);
    });
  }

  /**
   * Load a PDF from an ArrayBuffer.
   * @param {ArrayBuffer} arrayBuffer
   * @param {string} fileName
   * @param {string} [password]
   * @returns {Promise<void>}
   */
  async loadDocument(arrayBuffer, fileName, password) {
    this.closeDocument();
    // Keep a copy of the raw bytes — never pass this directly to getDocument
    // because pdf.js transfers the buffer to its worker, neutering the original.
    this._arrayBuffer = arrayBuffer instanceof Uint8Array
      ? arrayBuffer.buffer.slice(0)
      : arrayBuffer.slice(0);
    this._fileName = fileName;

    // Pass a SEPARATE copy to pdf.js so our stored copy survives
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(this._arrayBuffer.slice(0)),
      password: password || undefined,
    });

    loadingTask.onPassword = (updatePassword, reason) => {
      this._eventBus.emit(EVENTS.PASSWORD_REQUIRED, {
        reason,
        resolve: (pw) => updatePassword(pw),
        reject: () => loadingTask.destroy(),
      });
    };

    this._pdfDoc = await loadingTask.promise;
    this._totalPages = this._pdfDoc.numPages;
    this._currentPage = 1;

    // Gather page dimensions
    this._pageDimensions = [];
    for (let i = 1; i <= this._totalPages; i++) {
      const page = await this._pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      this._pageDimensions.push({ width: viewport.width, height: viewport.height });
    }

    this._createPagePlaceholders();
    this._renderVisiblePages();

    this._eventBus.emit(EVENTS.DOCUMENT_LOADED, {
      fileName: this._fileName,
      totalPages: this._totalPages,
    });
  }

  /**
   * Close the current document and clean up.
   */
  closeDocument() {
    // Cancel all render tasks
    for (const task of this._renderTasks.values()) {
      task.cancel();
    }
    this._renderTasks.clear();
    this._renderedPages.clear();
    this._visiblePages.clear();
    this._pageCanvases.clear();

    if (this._intersectionObserver) {
      this._intersectionObserver.disconnect();
    }

    if (this._pdfDoc) {
      this._pdfDoc.destroy();
      this._pdfDoc = null;
    }

    if (this._viewerPages) {
      this._viewerPages.innerHTML = '';
    }
    this._totalPages = 0;
    this._currentPage = 1;
    // NOTE: Do NOT null _arrayBuffer here — TabManager may still need it
    this._fileName = '';
  }

  /**
   * Create placeholder elements for each page so we can scroll and use
   * IntersectionObserver to lazily render them.
   */
  _createPagePlaceholders() {
    if (!this._viewerPages) return;
    this._viewerPages.innerHTML = '';

    for (let i = 0; i < this._totalPages; i++) {
      const dim = this._pageDimensions[i];
      const w = dim.width * this._scale;
      const h = dim.height * this._scale;

      const wrapper = document.createElement('div');
      wrapper.className = 'viewer__page';
      wrapper.dataset.pageNum = i + 1;
      wrapper.style.width = `${w}px`;
      wrapper.style.height = `${h}px`;

      // Canvas
      const canvas = document.createElement('canvas');
      canvas.width = w * window.devicePixelRatio;
      canvas.height = h * window.devicePixelRatio;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      wrapper.appendChild(canvas);

      // Annotation overlay
      const annotLayer = document.createElement('div');
      annotLayer.className = 'viewer__page-annotation-layer';
      annotLayer.dataset.pageNum = i + 1;
      wrapper.appendChild(annotLayer);

      // Form field overlay
      const formLayer = document.createElement('div');
      formLayer.className = 'viewer__page-form-layer';
      formLayer.dataset.pageNum = i + 1;
      wrapper.appendChild(formLayer);

      this._viewerPages.appendChild(wrapper);
      this._pageCanvases.set(i + 1, canvas);
      this._intersectionObserver.observe(wrapper);
    }
  }

  /**
   * IntersectionObserver callback — track visible pages.
   */
  _onIntersection(entries) {
    for (const entry of entries) {
      const pageNum = parseInt(entry.target.dataset.pageNum, 10);
      if (entry.isIntersecting) {
        this._visiblePages.add(pageNum);
      } else {
        this._visiblePages.delete(pageNum);
      }
    }
    this._renderVisiblePages();
  }

  /**
   * Render pages in and around the visible viewport.
   */
  _renderVisiblePages() {
    if (!this._pdfDoc) return;

    const pagesToRender = new Set();
    for (const pageNum of this._visiblePages) {
      for (let i = pageNum - PAGE_BUFFER; i <= pageNum + PAGE_BUFFER; i++) {
        if (i >= 1 && i <= this._totalPages) {
          pagesToRender.add(i);
        }
      }
    }

    // Render pages that need it
    for (const pageNum of pagesToRender) {
      if (!this._renderedPages.has(pageNum)) {
        this._renderPage(pageNum);
      }
    }

    // Un-render pages far from viewport to free memory
    for (const pageNum of this._renderedPages) {
      if (!pagesToRender.has(pageNum)) {
        this._clearPage(pageNum);
      }
    }
  }

  /**
   * Render a single page to its canvas.
   */
  async _renderPage(pageNum) {
    if (this._renderTasks.has(pageNum)) return; // already rendering
    this._renderedPages.add(pageNum);

    try {
      const page = await this._pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: this._scale * window.devicePixelRatio });
      const canvas = this._pageCanvases.get(pageNum);
      if (!canvas) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const ctx = canvas.getContext('2d');
      const renderTask = page.render({ canvasContext: ctx, viewport });
      this._renderTasks.set(pageNum, renderTask);

      await renderTask.promise;
      this._renderTasks.delete(pageNum);
    } catch (err) {
      this._renderTasks.delete(pageNum);
      if (err.name !== 'RenderingCancelledException') {
        console.error(`[PDFViewerEngine] Error rendering page ${pageNum}:`, err);
      }
    }
  }

  /**
   * Clear a rendered page to free memory.
   */
  _clearPage(pageNum) {
    const canvas = this._pageCanvases.get(pageNum);
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    this._renderedPages.delete(pageNum);
  }

  /**
   * Determine current page based on scroll position.
   */
  _updateCurrentPage() {
    if (!this._viewerContainer || this._visiblePages.size === 0) return;
    const sorted = [...this._visiblePages].sort((a, b) => a - b);
    const newPage = sorted[0];
    if (newPage !== this._currentPage) {
      this._currentPage = newPage;
      this._eventBus.emit(EVENTS.PAGE_CHANGED, { page: newPage, total: this._totalPages });
    }
  }

  // --- Public API ---

  /** @returns {number} */
  get currentPage() { return this._currentPage; }

  /** @returns {number} */
  get totalPages() { return this._totalPages; }

  /** @returns {number} */
  get scale() { return this._scale; }

  /** @returns {string} */
  get fileName() { return this._fileName; }

  /** @returns {ArrayBuffer|null} */
  get arrayBuffer() { return this._arrayBuffer; }

  /** @returns {import('pdfjs-dist').PDFDocumentProxy|null} */
  get pdfDoc() { return this._pdfDoc; }

  /**
   * Navigate to a specific page.
   * @param {number} pageNum
   */
  goToPage(pageNum) {
    const target = Math.max(1, Math.min(pageNum, this._totalPages));
    const wrapper = this._viewerPages?.querySelector(`[data-page-num="${target}"]`);
    if (wrapper) {
      wrapper.scrollIntoView({ behavior: 'smooth', block: 'start' });
      this._currentPage = target;
      this._eventBus.emit(EVENTS.PAGE_CHANGED, { page: target, total: this._totalPages });
    }
  }

  /** Go to previous page */
  prevPage() {
    if (this._currentPage > 1) this.goToPage(this._currentPage - 1);
  }

  /** Go to next page */
  nextPage() {
    if (this._currentPage < this._totalPages) this.goToPage(this._currentPage + 1);
  }

  /**
   * Set zoom level.
   * @param {number|string} value — numeric scale or 'fit-width'/'fit-page'
   */
  setZoom(value) {
    if (value === ZOOM_FIT_WIDTH || value === ZOOM_FIT_PAGE) {
      this._scaleMode = value;
      this._applyFitZoom();
    } else {
      const numVal = parseFloat(value);
      if (isNaN(numVal)) return;
      this._scaleMode = null;
      this._scale = Math.max(ZOOM_MIN, Math.min(numVal, ZOOM_MAX));
    }
    this._reRenderAll();
    this._eventBus.emit(EVENTS.ZOOM_CHANGED, { scale: this._scale, mode: this._scaleMode });
  }

  /** Zoom in by one step */
  zoomIn() {
    this.setZoom(Math.min(this._scale + ZOOM_STEP, ZOOM_MAX));
  }

  /** Zoom out by one step */
  zoomOut() {
    this.setZoom(Math.max(this._scale - ZOOM_STEP, ZOOM_MIN));
  }

  /** Apply fit-width or fit-page zoom based on container size */
  _applyFitZoom() {
    if (!this._viewerContainer || this._pageDimensions.length === 0) return;
    const containerWidth = this._viewerContainer.clientWidth - 40; // padding
    const containerHeight = this._viewerContainer.clientHeight - 40;
    const firstPage = this._pageDimensions[0];

    if (this._scaleMode === ZOOM_FIT_WIDTH) {
      this._scale = containerWidth / firstPage.width;
    } else if (this._scaleMode === ZOOM_FIT_PAGE) {
      const scaleW = containerWidth / firstPage.width;
      const scaleH = containerHeight / firstPage.height;
      this._scale = Math.min(scaleW, scaleH);
    }
  }

  /** Re-render all page placeholders with new scale */
  _reRenderAll() {
    if (!this._viewerPages) return;
    this._renderedPages.clear();
    for (const task of this._renderTasks.values()) {
      task.cancel();
    }
    this._renderTasks.clear();
    this._createPagePlaceholders();

    // Scroll back to current page
    requestAnimationFrame(() => {
      const wrapper = this._viewerPages?.querySelector(
        `[data-page-num="${this._currentPage}"]`,
      );
      if (wrapper) {
        wrapper.scrollIntoView({ block: 'start' });
      }
    });
  }

  /**
   * Get page dimensions at current scale.
   * @param {number} pageNum
   * @returns {{width: number, height: number} | null}
   */
  getPageDimensions(pageNum) {
    const dim = this._pageDimensions[pageNum - 1];
    if (!dim) return null;
    return { width: dim.width * this._scale, height: dim.height * this._scale };
  }

  /**
   * Get the page wrapper element.
   * @param {number} pageNum
   * @returns {HTMLElement|null}
   */
  getPageElement(pageNum) {
    return this._viewerPages?.querySelector(`[data-page-num="${pageNum}"]`) || null;
  }
}
