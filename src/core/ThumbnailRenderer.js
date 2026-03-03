/**
 * ThumbnailRenderer — Renders low-res page thumbnails in the sidebar.
 * Uses IntersectionObserver for lazy loading.
 */
import { THUMBNAIL_SCALE, EVENTS } from '@/utils/constants.js';

export class ThumbnailRenderer {
  /**
   * @param {import('@/utils/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this._eventBus = eventBus;
    /** @type {HTMLElement|null} */
    this._container = null;
    /** @type {import('pdfjs-dist').PDFDocumentProxy|null} */
    this._pdfDoc = null;
    this._thumbnailElements = new Map(); // pageNum -> element
    this._renderedThumbnails = new Set();
    this._intersectionObserver = null;
    this._activePage = 1;
  }

  /**
   * Initialize with sidebar container.
   */
  init(container) {
    this._container = container;

    this._intersectionObserver = new IntersectionObserver(
      (entries) => this._onIntersection(entries),
      { root: container, rootMargin: '100% 0px' },
    );

    // Listen for page changes to update active thumbnail
    this._eventBus.on(EVENTS.PAGE_CHANGED, ({ page }) => {
      this._setActiveThumbnail(page);
    });
  }

  /**
   * Generate thumbnails for a loaded PDF.
   * @param {import('pdfjs-dist').PDFDocumentProxy} pdfDoc
   */
  async generate(pdfDoc) {
    this.clear();
    this._pdfDoc = pdfDoc;

    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const thumb = this._createThumbnailElement(i);
      this._container.appendChild(thumb);
      this._thumbnailElements.set(i, thumb);
      this._intersectionObserver.observe(thumb);
    }

    this._setActiveThumbnail(1);
  }

  /**
   * Clear all thumbnails.
   */
  clear() {
    this._intersectionObserver?.disconnect();
    this._thumbnailElements.clear();
    this._renderedThumbnails.clear();
    if (this._container) this._container.innerHTML = '';
    this._pdfDoc = null;
  }

  /**
   * Create the DOM element for a thumbnail.
   */
  _createThumbnailElement(pageNum) {
    const wrapper = document.createElement('div');
    wrapper.className = 'thumbnail';
    wrapper.dataset.pageNum = pageNum;
    wrapper.draggable = true;

    const canvasWrapper = document.createElement('div');
    canvasWrapper.className = 'thumbnail__canvas-wrapper';
    const canvas = document.createElement('canvas');
    canvasWrapper.appendChild(canvas);
    wrapper.appendChild(canvasWrapper);

    const label = document.createElement('span');
    label.className = 'thumbnail__label';
    label.textContent = pageNum;
    wrapper.appendChild(label);

    // Click to navigate
    wrapper.addEventListener('click', () => {
      this._eventBus.emit('thumbnail:clicked', { page: pageNum });
    });

    // Drag & drop for reordering
    wrapper.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', pageNum);
      wrapper.classList.add('thumbnail--dragging');
    });

    wrapper.addEventListener('dragend', () => {
      wrapper.classList.remove('thumbnail--dragging');
      this._clearDropIndicators();
    });

    wrapper.addEventListener('dragover', (e) => {
      e.preventDefault();
      this._clearDropIndicators();
      const rect = wrapper.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (e.clientY < midY) {
        wrapper.classList.add('thumbnail--drag-over-top');
      } else {
        wrapper.classList.add('thumbnail--drag-over-bottom');
      }
    });

    wrapper.addEventListener('dragleave', () => {
      wrapper.classList.remove('thumbnail--drag-over-top', 'thumbnail--drag-over-bottom');
    });

    wrapper.addEventListener('drop', (e) => {
      e.preventDefault();
      const fromPage = parseInt(e.dataTransfer.getData('text/plain'), 10);
      const rect = wrapper.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      const insertBefore = e.clientY < midY;
      let toPage = pageNum;
      if (!insertBefore) toPage += 1;

      this._clearDropIndicators();
      if (fromPage !== toPage && fromPage !== toPage - 1) {
        this._eventBus.emit(EVENTS.PAGES_REORDERED, { from: fromPage, to: toPage });
      }
    });

    return wrapper;
  }

  /**
   * IntersectionObserver callback — render thumbnails as they become visible.
   */
  _onIntersection(entries) {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        const pageNum = parseInt(entry.target.dataset.pageNum, 10);
        if (!this._renderedThumbnails.has(pageNum)) {
          this._renderThumbnail(pageNum);
        }
      }
    }
  }

  /**
   * Render a single thumbnail.
   */
  async _renderThumbnail(pageNum) {
    if (!this._pdfDoc || this._renderedThumbnails.has(pageNum)) return;
    this._renderedThumbnails.add(pageNum);

    try {
      const page = await this._pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: THUMBNAIL_SCALE });
      const thumb = this._thumbnailElements.get(pageNum);
      if (!thumb) return;

      const canvas = thumb.querySelector('canvas');
      const dpr = window.devicePixelRatio || 1;
      canvas.width = viewport.width * dpr;
      canvas.height = viewport.height * dpr;
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);
      await page.render({ canvasContext: ctx, viewport }).promise;
    } catch (err) {
      console.error(`[ThumbnailRenderer] Error rendering thumbnail ${pageNum}:`, err);
    }
  }

  /**
   * Highlight the active thumbnail.
   */
  _setActiveThumbnail(pageNum) {
    this._activePage = pageNum;
    for (const [num, el] of this._thumbnailElements) {
      el.classList.toggle('thumbnail--active', num === pageNum);
    }

    // Scroll active thumbnail into view
    const activeThumb = this._thumbnailElements.get(pageNum);
    if (activeThumb) {
      activeThumb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  /**
   * Clear all drag-over indicators.
   */
  _clearDropIndicators() {
    for (const el of this._thumbnailElements.values()) {
      el.classList.remove('thumbnail--drag-over-top', 'thumbnail--drag-over-bottom');
    }
  }
}
