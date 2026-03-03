/**
 * AnnotationToolbar — Floating toolbar for annotation tools with color/size pickers.
 */
import {
  ANNOTATION_TYPES, ANNOTATION_COLORS, ANNOTATION_DEFAULT_COLOR,
  ANNOTATION_DEFAULT_STROKE_WIDTH,
} from '@/utils/constants.js';

export class AnnotationToolbar {
  /**
   * @param {import('@/features/annotations/AnnotationManager.js').AnnotationManager} annotationManager
   */
  constructor(annotationManager) {
    this._manager = annotationManager;
    this._containerEl = null;
    this._activeTool = null;
    this._activeColor = ANNOTATION_DEFAULT_COLOR;
    this._strokeWidth = ANNOTATION_DEFAULT_STROKE_WIDTH;
  }

  /**
   * Initialize toolbar with its DOM element.
   * @param {HTMLElement} containerEl
   */
  init(containerEl) {
    this._containerEl = containerEl;
    this._render();
  }

  /** Show the annotation toolbar. */
  show() {
    if (this._containerEl) this._containerEl.hidden = false;
  }

  /** Hide the annotation toolbar. */
  hide() {
    if (this._containerEl) this._containerEl.hidden = true;
    this._activeTool = null;
    this._manager.deactivate();
    this._updateActiveState();
  }

  /** Toggle visibility. */
  toggle() {
    if (this._containerEl?.hidden) {
      this.show();
    } else {
      this.hide();
    }
  }

  _render() {
    if (!this._containerEl) return;

    const tools = [
      { type: ANNOTATION_TYPES.HIGHLIGHT, label: 'Highlight', icon: this._highlightIcon() },
      { type: ANNOTATION_TYPES.STICKY_NOTE, label: 'Sticky Note', icon: this._stickyIcon() },
      { type: ANNOTATION_TYPES.FREEHAND, label: 'Draw', icon: this._penIcon() },
      { type: ANNOTATION_TYPES.RECTANGLE, label: 'Rectangle', icon: this._rectIcon() },
      { type: ANNOTATION_TYPES.ELLIPSE, label: 'Ellipse', icon: this._ellipseIcon() },
      { type: ANNOTATION_TYPES.LINE, label: 'Line', icon: this._lineIcon() },
      { type: ANNOTATION_TYPES.TEXT_BOX, label: 'Text', icon: this._textIcon() },
    ];

    // Tool buttons
    let html = '';
    for (const tool of tools) {
      html += `<button class="toolbar__btn" data-tool="${tool.type}" title="${tool.label}">${tool.icon}</button>`;
    }

    // Separator
    html += '<div class="toolbar__separator"></div>';

    // Color picker
    html += '<div class="annotation-toolbar__color-picker">';
    for (const color of ANNOTATION_COLORS) {
      html += `<div class="annotation-toolbar__color-swatch${color === this._activeColor ? ' annotation-toolbar__color-swatch--active' : ''}" data-color="${color}" style="background:${color}"></div>`;
    }
    html += '</div>';

    // Separator
    html += '<div class="toolbar__separator"></div>';

    // Stroke width
    html += `<input type="range" class="annotation-toolbar__size-slider" min="1" max="10" value="${this._strokeWidth}" title="Stroke Width">`;

    this._containerEl.innerHTML = html;

    // Bind events
    for (const btn of this._containerEl.querySelectorAll('[data-tool]')) {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.tool;
        if (this._activeTool === tool) {
          this._activeTool = null;
          this._manager.deactivate();
        } else {
          this._activeTool = tool;
          this._manager.setTool(tool);
        }
        this._updateActiveState();
      });
    }

    for (const swatch of this._containerEl.querySelectorAll('[data-color]')) {
      swatch.addEventListener('click', () => {
        this._activeColor = swatch.dataset.color;
        this._manager.setColor(this._activeColor);
        this._updateColorState();
      });
    }

    const slider = this._containerEl.querySelector('.annotation-toolbar__size-slider');
    if (slider) {
      slider.addEventListener('input', (e) => {
        this._strokeWidth = parseInt(e.target.value, 10);
        this._manager.setStrokeWidth(this._strokeWidth);
      });
    }
  }

  _updateActiveState() {
    const buttons = this._containerEl?.querySelectorAll('[data-tool]');
    if (!buttons) return;
    for (const btn of buttons) {
      btn.classList.toggle('toolbar__btn--active', btn.dataset.tool === this._activeTool);
    }
  }

  _updateColorState() {
    const swatches = this._containerEl?.querySelectorAll('[data-color]');
    if (!swatches) return;
    for (const s of swatches) {
      s.classList.toggle('annotation-toolbar__color-swatch--active', s.dataset.color === this._activeColor);
    }
  }

  // --- SVG Icons ---
  _highlightIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';
  }
  _stickyIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  }
  _penIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/></svg>';
  }
  _rectIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>';
  }
  _ellipseIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="12" rx="10" ry="8"/></svg>';
  }
  _lineIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="19" x2="19" y2="5"/></svg>';
  }
  _textIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9.5" y1="20" x2="14.5" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>';
  }
}
