/**
 * AnnotationManager — Create, select, and delete annotations on PDF pages.
 * Renders annotation overlays using Canvas on top of PDF pages.
 */
import {
  ANNOTATION_TYPES, ANNOTATION_DEFAULT_COLOR,
  ANNOTATION_DEFAULT_STROKE_WIDTH, EVENTS,
} from '@/utils/constants.js';

export class AnnotationManager {
  /**
   * @param {import('@/utils/EventBus.js').EventBus} eventBus
   * @param {import('@/core/PDFViewerEngine.js').PDFViewerEngine} viewerEngine
   */
  constructor(eventBus, viewerEngine) {
    this._eventBus = eventBus;
    this._viewerEngine = viewerEngine;

    /** @type {Map<number, Annotation[]>} pageNum -> annotations */
    this._annotations = new Map();
    this._activeTool = null;
    this._activeColor = ANNOTATION_DEFAULT_COLOR;
    this._activeStrokeWidth = ANNOTATION_DEFAULT_STROKE_WIDTH;
    this._currentDrawing = null;
    this._nextId = 1;
    this._isActive = false;
  }

  /**
   * @typedef {Object} Annotation
   * @property {number} id
   * @property {string} type
   * @property {number} pageNum
   * @property {string} color
   * @property {number} strokeWidth
   * @property {Object} data — type-specific (rect, points, text, etc.)
   */

  /**
   * Activate annotation mode with a specific tool.
   * @param {string} toolType — one of ANNOTATION_TYPES
   */
  setTool(toolType) {
    this._activeTool = toolType;
    this._isActive = !!toolType;

    // Toggle annotation layers
    const layers = document.querySelectorAll('.viewer__page-annotation-layer');
    for (const layer of layers) {
      layer.classList.toggle('viewer__page-annotation-layer--active', this._isActive);
    }

    if (this._isActive) {
      this._attachDrawingListeners();
    } else {
      this._detachDrawingListeners();
    }

    this._eventBus.emit(EVENTS.ANNOTATION_TOOL_SELECTED, { tool: toolType });
  }

  /** Deactivate annotation mode. */
  deactivate() {
    this.setTool(null);
  }

  /** Set the active drawing color. */
  setColor(color) {
    this._activeColor = color;
  }

  /** Set the active stroke width. */
  setStrokeWidth(width) {
    this._activeStrokeWidth = width;
  }

  /**
   * Get all annotations for a page.
   * @param {number} pageNum
   * @returns {Annotation[]}
   */
  getAnnotations(pageNum) {
    return this._annotations.get(pageNum) || [];
  }

  /**
   * Get all annotations across all pages.
   * @returns {Map<number, Annotation[]>}
   */
  getAllAnnotations() {
    return this._annotations;
  }

  /**
   * Add an annotation programmatically.
   * @param {Annotation} annotation
   */
  addAnnotation(annotation) {
    const id = annotation.id || this._nextId++;
    const annot = { ...annotation, id };
    if (!this._annotations.has(annot.pageNum)) {
      this._annotations.set(annot.pageNum, []);
    }
    this._annotations.get(annot.pageNum).push(annot);
    this._renderAnnotationsForPage(annot.pageNum);
    this._eventBus.emit(EVENTS.ANNOTATION_CREATED, annot);
    return annot;
  }

  /**
   * Delete an annotation by ID.
   * @param {number} annotId
   * @param {number} pageNum
   */
  deleteAnnotation(annotId, pageNum) {
    const list = this._annotations.get(pageNum);
    if (!list) return;
    const idx = list.findIndex((a) => a.id === annotId);
    if (idx >= 0) {
      const [removed] = list.splice(idx, 1);
      this._renderAnnotationsForPage(pageNum);
      this._eventBus.emit(EVENTS.ANNOTATION_DELETED, removed);
    }
  }

  /**
   * Clear all annotations.
   */
  clearAll() {
    this._annotations.clear();
  }

  /**
   * Import existing annotations (e.g., when loading from saved state).
   * @param {Map<number, Annotation[]>} annotations
   */
  importAnnotations(annotations) {
    this._annotations = new Map(annotations);
    for (const pageNum of this._annotations.keys()) {
      this._renderAnnotationsForPage(pageNum);
    }
  }

  // --- Drawing listeners ---

  _attachDrawingListeners() {
    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onMouseMove = this._handleMouseMove.bind(this);
    this._onMouseUp = this._handleMouseUp.bind(this);

    document.addEventListener('mousedown', this._onMouseDown);
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('mouseup', this._onMouseUp);
  }

  _detachDrawingListeners() {
    if (this._onMouseDown) document.removeEventListener('mousedown', this._onMouseDown);
    if (this._onMouseMove) document.removeEventListener('mousemove', this._onMouseMove);
    if (this._onMouseUp) document.removeEventListener('mouseup', this._onMouseUp);
  }

  _handleMouseDown(e) {
    const layer = e.target.closest('.viewer__page-annotation-layer--active');
    if (!layer) return;

    const pageNum = parseInt(layer.dataset.pageNum, 10);
    const rect = layer.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    this._currentDrawing = {
      type: this._activeTool,
      pageNum,
      color: this._activeColor,
      strokeWidth: this._activeStrokeWidth,
      startX: x,
      startY: y,
      points: [{ x, y }],
      width: rect.width,
      height: rect.height,
    };
  }

  _handleMouseMove(e) {
    if (!this._currentDrawing) return;

    const layer = document.querySelector(
      `.viewer__page-annotation-layer[data-page-num="${this._currentDrawing.pageNum}"]`,
    );
    if (!layer) return;

    const rect = layer.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    this._currentDrawing.points.push({ x, y });
    this._currentDrawing.endX = x;
    this._currentDrawing.endY = y;

    this._renderLivePreview(layer, this._currentDrawing);
  }

  _handleMouseUp(e) {
    if (!this._currentDrawing) return;

    const drawing = this._currentDrawing;
    this._currentDrawing = null;

    // Build annotation data based on type
    const data = this._buildAnnotationData(drawing);
    if (!data) return;

    this.addAnnotation({
      type: drawing.type,
      pageNum: drawing.pageNum,
      color: drawing.color,
      strokeWidth: drawing.strokeWidth,
      data,
    });
  }

  /**
   * Build type-specific annotation data from a drawing.
   */
  _buildAnnotationData(drawing) {
    const { type, startX, startY, endX, endY, points, width, height } = drawing;
    // Normalize to 0-1 coordinates for resolution independence
    const norm = (x, y) => ({ x: x / width, y: y / height });

    switch (type) {
      case ANNOTATION_TYPES.HIGHLIGHT:
      case ANNOTATION_TYPES.RECTANGLE:
      case ANNOTATION_TYPES.ELLIPSE:
        if (!endX || !endY) return null;
        return {
          rect: {
            x: Math.min(startX, endX) / width,
            y: Math.min(startY, endY) / height,
            w: Math.abs(endX - startX) / width,
            h: Math.abs(endY - startY) / height,
          },
        };

      case ANNOTATION_TYPES.LINE:
        if (!endX || !endY) return null;
        return { start: norm(startX, startY), end: norm(endX, endY) };

      case ANNOTATION_TYPES.FREEHAND:
        if (points.length < 2) return null;
        return { points: points.map((p) => norm(p.x, p.y)) };

      case ANNOTATION_TYPES.TEXT_BOX:
        return {
          rect: {
            x: startX / width,
            y: startY / height,
            w: 0.2,
            h: 0.05,
          },
          text: '',
        };

      case ANNOTATION_TYPES.STICKY_NOTE:
        return { position: norm(startX, startY), text: '' };

      default:
        return null;
    }
  }

  /**
   * Render a live preview while drawing.
   */
  _renderLivePreview(layer, drawing) {
    let canvas = layer.querySelector('.annotation-preview-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'annotation-preview-canvas';
      canvas.style.position = 'absolute';
      canvas.style.inset = '0';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.pointerEvents = 'none';
      layer.appendChild(canvas);
    }
    canvas.width = layer.offsetWidth;
    canvas.height = layer.offsetHeight;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = drawing.color;
    ctx.lineWidth = drawing.strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const { type, startX, startY, endX, endY, points } = drawing;

    switch (type) {
      case ANNOTATION_TYPES.RECTANGLE:
        ctx.strokeRect(startX, startY, (endX || startX) - startX, (endY || startY) - startY);
        break;

      case ANNOTATION_TYPES.HIGHLIGHT:
        ctx.fillStyle = drawing.color + '55';
        ctx.fillRect(startX, startY, (endX || startX) - startX, (endY || startY) - startY);
        break;

      case ANNOTATION_TYPES.ELLIPSE:
        ctx.beginPath();
        const rx = Math.abs(((endX || startX) - startX) / 2);
        const ry = Math.abs(((endY || startY) - startY) / 2);
        const cx = startX + ((endX || startX) - startX) / 2;
        const cy = startY + ((endY || startY) - startY) / 2;
        ctx.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI);
        ctx.stroke();
        break;

      case ANNOTATION_TYPES.LINE:
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX || startX, endY || startY);
        ctx.stroke();
        break;

      case ANNOTATION_TYPES.FREEHAND:
        if (points.length < 2) break;
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x, points[i].y);
        }
        ctx.stroke();
        break;
    }
  }

  /**
   * Render all annotations for a specific page onto its annotation layer.
   */
  _renderAnnotationsForPage(pageNum) {
    const layer = document.querySelector(
      `.viewer__page-annotation-layer[data-page-num="${pageNum}"]`,
    );
    if (!layer) return;

    // Remove old annotation canvas (but keep preview)
    const existing = layer.querySelector('.annotation-canvas');
    if (existing) existing.remove();

    const annotations = this._annotations.get(pageNum);
    if (!annotations || annotations.length === 0) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'annotation-canvas';
    canvas.style.position = 'absolute';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.width = layer.offsetWidth;
    canvas.height = layer.offsetHeight;
    layer.prepend(canvas);

    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    for (const annot of annotations) {
      ctx.strokeStyle = annot.color;
      ctx.fillStyle = annot.color;
      ctx.lineWidth = annot.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const { data } = annot;

      switch (annot.type) {
        case ANNOTATION_TYPES.RECTANGLE:
          ctx.strokeRect(data.rect.x * w, data.rect.y * h, data.rect.w * w, data.rect.h * h);
          break;

        case ANNOTATION_TYPES.HIGHLIGHT:
          ctx.globalAlpha = 0.3;
          ctx.fillRect(data.rect.x * w, data.rect.y * h, data.rect.w * w, data.rect.h * h);
          ctx.globalAlpha = 1;
          break;

        case ANNOTATION_TYPES.ELLIPSE:
          ctx.beginPath();
          ctx.ellipse(
            (data.rect.x + data.rect.w / 2) * w,
            (data.rect.y + data.rect.h / 2) * h,
            (data.rect.w / 2) * w,
            (data.rect.h / 2) * h,
            0, 0, 2 * Math.PI,
          );
          ctx.stroke();
          break;

        case ANNOTATION_TYPES.LINE:
          ctx.beginPath();
          ctx.moveTo(data.start.x * w, data.start.y * h);
          ctx.lineTo(data.end.x * w, data.end.y * h);
          ctx.stroke();
          break;

        case ANNOTATION_TYPES.FREEHAND:
          if (data.points.length < 2) break;
          ctx.beginPath();
          ctx.moveTo(data.points[0].x * w, data.points[0].y * h);
          for (let i = 1; i < data.points.length; i++) {
            ctx.lineTo(data.points[i].x * w, data.points[i].y * h);
          }
          ctx.stroke();
          break;

        case ANNOTATION_TYPES.STICKY_NOTE:
          this._drawStickyNote(ctx, data.position.x * w, data.position.y * h, annot.color);
          break;
      }
    }
  }

  /**
   * Draw a sticky note icon.
   */
  _drawStickyNote(ctx, x, y, color) {
    const s = 24;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + s, y);
    ctx.lineTo(x + s, y + s - 6);
    ctx.lineTo(x + s - 6, y + s);
    ctx.lineTo(x, y + s);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Fold corner
    ctx.beginPath();
    ctx.moveTo(x + s - 6, y + s);
    ctx.lineTo(x + s - 6, y + s - 6);
    ctx.lineTo(x + s, y + s - 6);
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fill();
  }

  /** @returns {boolean} */
  get isActive() { return this._isActive; }
  /** @returns {string|null} */
  get activeTool() { return this._activeTool; }
  /** @returns {string} */
  get activeColor() { return this._activeColor; }
}
