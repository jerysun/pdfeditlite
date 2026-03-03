/**
 * FormManager — Detect, render, and manage interactive PDF form fields.
 *
 * Uses pdf.js's AnnotationStorage for saving — this handles encrypted PDFs
 * natively because pdf.js decrypts on load and re-serializes correctly.
 */
import { FORM_FIELD_TYPES, EVENTS } from '@/utils/constants.js';

export class FormManager {
  /**
   * @param {import('@/utils/EventBus.js').EventBus} eventBus
   * @param {import('@/core/PDFViewerEngine.js').PDFViewerEngine} viewerEngine
   */
  constructor(eventBus, viewerEngine) {
    this._eventBus = eventBus;
    this._viewerEngine = viewerEngine;
    /** @type {Map<number, FormField[]>} pageNum -> fields */
    this._fields = new Map();
    this._isActive = false;
    /** @type {import('pdfjs-dist').PDFDocumentProxy|null} */
    this._pdfDoc = null;
  }

  /**
   * @typedef {Object} FormField
   * @property {string} name
   * @property {string} annotationId — pdf.js annotation ID for AnnotationStorage
   * @property {string} type
   * @property {number} pageNum
   * @property {Object} rect — {x, y, width, height} in normalized 0-1
   * @property {any} value
   * @property {any} originalValue — value at load time (for dirty checking)
   * @property {string[]} [options] — for dropdowns/listboxes
   * @property {boolean} [readOnly]
   * @property {boolean} [modified] — whether user changed this field
   */

  /**
   * Detect and render form fields for the loaded PDF.
   * @param {import('pdfjs-dist').PDFDocumentProxy} pdfDoc
   */
  async detectFields(pdfDoc) {
    this.clear();
    this._pdfDoc = pdfDoc;

    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const annotations = await page.getAnnotations();
      const viewport = page.getViewport({ scale: 1 });

      const fields = [];
      for (const annot of annotations) {
        if (annot.subtype === 'Widget') {
          const field = this._parseWidgetAnnotation(annot, i, viewport);
          if (field) fields.push(field);
        }
      }

      if (fields.length > 0) {
        this._fields.set(i, fields);
      }
    }
  }

  /**
   * Parse a pdf.js widget annotation into our FormField format.
   */
  _parseWidgetAnnotation(annot, pageNum, viewport) {
    const rect = annot.rect;
    if (!rect || rect.length < 4) return null;

    // Normalize rect to 0-1 coordinates
    const x = rect[0] / viewport.width;
    const y = 1 - rect[3] / viewport.height; // flip Y
    const width = (rect[2] - rect[0]) / viewport.width;
    const height = (rect[3] - rect[1]) / viewport.height;

    let type = FORM_FIELD_TYPES.TEXT;
    if (annot.checkBox) type = FORM_FIELD_TYPES.CHECKBOX;
    else if (annot.radioButton) type = FORM_FIELD_TYPES.RADIO;
    else if (annot.combo) type = FORM_FIELD_TYPES.DROPDOWN;
    else if (annot.listBox) type = FORM_FIELD_TYPES.LISTBOX;
    else if (annot.pushButton) type = FORM_FIELD_TYPES.BUTTON;

    // For checkboxes: fieldValue is the current state ('Yes'/'Off'/null).
    // buttonValue is the EXPORT value when checked — do NOT use it as a fallback!
    let currentValue;
    if (type === FORM_FIELD_TYPES.CHECKBOX) {
      // Checked if fieldValue matches the export value, or is a truthy check indicator
      const fv = annot.fieldValue;
      currentValue = (fv === 'Yes' || fv === 'On' || fv === annot.buttonValue) && fv !== 'Off' && fv != null;
    } else {
      currentValue = annot.fieldValue ?? '';
    }

    return {
      name: annot.fieldName || `field_${pageNum}_${Math.random().toString(36).slice(2, 8)}`,
      annotationId: annot.id, // pdf.js annotation ID — critical for AnnotationStorage
      type,
      pageNum,
      rect: { x, y, width, height },
      value: currentValue,
      originalValue: currentValue,
      options: annot.options?.map((o) => o.displayValue || o.exportValue || '') || [],
      readOnly: annot.readOnly || false,
      modified: false,
    };
  }

  /**
   * Render form field overlays on page form layers.
   */
  renderFields() {
    for (const [pageNum, fields] of this._fields) {
      this._renderFieldsForPage(pageNum, fields);
    }
    this._isActive = true;
  }

  /**
   * Render form fields for a specific page.
   */
  _renderFieldsForPage(pageNum, fields) {
    const layer = document.querySelector(
      `.viewer__page-form-layer[data-page-num="${pageNum}"]`,
    );
    if (!layer) return;
    layer.innerHTML = '';

    const pageEl = this._viewerEngine.getPageElement(pageNum);
    if (!pageEl) return;

    const pageW = pageEl.offsetWidth;
    const pageH = pageEl.offsetHeight;

    for (const field of fields) {
      const el = this._createFieldElement(field, pageW, pageH);
      if (el) {
        layer.appendChild(el);
      }
    }
  }

  /**
   * Create an HTML form element for a field.
   */
  _createFieldElement(field, pageW, pageH) {
    const { rect, type, name, value, options, readOnly } = field;
    const style = `
      position: absolute;
      left: ${rect.x * 100}%;
      top: ${rect.y * 100}%;
      width: ${rect.width * 100}%;
      height: ${rect.height * 100}%;
      pointer-events: auto;
    `;

    let el;

    switch (type) {
      case FORM_FIELD_TYPES.TEXT: {
        el = document.createElement('input');
        el.type = 'text';
        el.value = value || '';
        el.name = name;
        el.readOnly = readOnly;
        el.className = 'form-field form-field--text';
        el.style.cssText = style + `
          border: 1px solid rgba(20, 115, 230, 0.4);
          background: rgba(20, 115, 230, 0.05);
          font-size: ${Math.max(10, rect.height * pageH * 0.6)}px;
          padding: 2px 4px;
          font-family: var(--font-family);
          outline: none;
          box-sizing: border-box;
        `;
        break;
      }

      case FORM_FIELD_TYPES.CHECKBOX: {
        el = document.createElement('input');
        el.type = 'checkbox';
        el.checked = value === 'Yes' || value === 'On' || value === true;
        el.name = name;
        el.disabled = readOnly;
        el.className = 'form-field form-field--checkbox';
        el.style.cssText = style + `cursor: pointer; accent-color: var(--color-accent);`;
        break;
      }

      case FORM_FIELD_TYPES.RADIO: {
        el = document.createElement('input');
        el.type = 'radio';
        el.name = name;
        el.checked = !!value;
        el.disabled = readOnly;
        el.className = 'form-field form-field--radio';
        el.style.cssText = style + `cursor: pointer; accent-color: var(--color-accent);`;
        break;
      }

      case FORM_FIELD_TYPES.DROPDOWN: {
        el = document.createElement('select');
        el.name = name;
        el.disabled = readOnly;
        el.className = 'form-field form-field--dropdown';
        el.style.cssText = style + `
          border: 1px solid rgba(20, 115, 230, 0.4);
          background: rgba(20, 115, 230, 0.05);
          font-size: ${Math.max(10, rect.height * pageH * 0.6)}px;
          font-family: var(--font-family);
          outline: none;
        `;
        for (const opt of options) {
          const option = document.createElement('option');
          option.value = opt;
          option.textContent = opt;
          if (opt === value) option.selected = true;
          el.appendChild(option);
        }
        break;
      }

      case FORM_FIELD_TYPES.BUTTON:
        return null; // Skip push buttons

      default:
        return null;
    }

    if (el) {
      el.addEventListener('change', (e) => {
        let newValue;
        if (type === FORM_FIELD_TYPES.CHECKBOX) {
          newValue = e.target.checked;
        } else if (type === FORM_FIELD_TYPES.RADIO) {
          newValue = e.target.checked;
        } else {
          newValue = e.target.value;
        }
        field.value = newValue;
        field.modified = true;
        this._eventBus.emit(EVENTS.FORM_FIELD_CHANGED, { name, value: newValue, pageNum: field.pageNum });
      });

      el.addEventListener('input', (e) => {
        if (type === FORM_FIELD_TYPES.TEXT) {
          field.value = e.target.value;
          field.modified = true;
        }
      });
    }

    return el;
  }

  /**
   * Push all field values into pdf.js's AnnotationStorage.
   * This is what enables pdf.js's saveDocument() to produce correct output.
   *
   * @param {import('pdfjs-dist').PDFDocumentProxy} pdfDoc
   */
  pushValuesToAnnotationStorage(pdfDoc) {
    const storage = pdfDoc.annotationStorage;
    if (!storage) {
      console.warn('[FormManager] No annotationStorage available on pdfDoc');
      return;
    }

    for (const fields of this._fields.values()) {
      for (const field of fields) {
        // ONLY push fields the user actually modified — leave others untouched
        if (!field.annotationId || !field.modified) continue;

        // Build the value object pdf.js expects
        let storageValue;
        switch (field.type) {
          case FORM_FIELD_TYPES.TEXT:
            storageValue = { value: String(field.value ?? '') };
            break;

          case FORM_FIELD_TYPES.CHECKBOX:
            storageValue = { value: field.value === true };
            break;

          case FORM_FIELD_TYPES.RADIO:
            storageValue = { value: field.value };
            break;

          case FORM_FIELD_TYPES.DROPDOWN:
          case FORM_FIELD_TYPES.LISTBOX:
            storageValue = { value: field.value };
            break;

          default:
            continue;
        }

        storage.setValue(field.annotationId, storageValue);
      }
    }
  }

  /**
   * Get all field values as a map of name -> value.
   * @returns {Map<string, any>}
   */
  getFieldValues() {
    const values = new Map();
    for (const fields of this._fields.values()) {
      for (const field of fields) {
        values.set(field.name, field.value);
      }
    }
    return values;
  }

  /**
   * Check if any fields have been modified by the user.
   * @returns {boolean}
   */
  hasModifiedFields() {
    for (const fields of this._fields.values()) {
      for (const field of fields) {
        if (field.modified) return true;
      }
    }
    return false;
  }

  /**
   * Get all fields.
   * @returns {Map<number, FormField[]>}
   */
  getAllFields() {
    return this._fields;
  }

  /**
   * Clear all form fields.
   */
  clear() {
    this._fields.clear();
    this._isActive = false;
    this._pdfDoc = null;
    const layers = document.querySelectorAll('.viewer__page-form-layer');
    for (const layer of layers) {
      layer.innerHTML = '';
    }
  }

  /** @returns {boolean} */
  get isActive() { return this._isActive; }
  /** @returns {boolean} */
  get hasFields() { return this._fields.size > 0; }
}

