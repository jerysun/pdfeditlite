/**
 * constants.js — Shared constants for PDFEditLite
 */

/** Zoom level presets */
export const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 5;
export const ZOOM_STEP = 0.25;
export const ZOOM_DEFAULT = 1;

/** Special zoom modes */
export const ZOOM_FIT_WIDTH = 'fit-width';
export const ZOOM_FIT_PAGE = 'fit-page';

/** Virtual scrolling — pages rendered outside the visible viewport + buffer */
export const PAGE_BUFFER = 3; // render 3 extra pages above & below viewport

/** Thumbnail rendering */
export const THUMBNAIL_SCALE = 0.2; // 20% of full page size
export const THUMBNAIL_MAX_WIDTH = 180;

/** Annotation types */
export const ANNOTATION_TYPES = {
  HIGHLIGHT: 'highlight',
  STICKY_NOTE: 'sticky-note',
  FREEHAND: 'freehand',
  RECTANGLE: 'rectangle',
  ELLIPSE: 'ellipse',
  LINE: 'line',
  TEXT_BOX: 'text-box',
};

/** Annotation default colors */
export const ANNOTATION_COLORS = [
  '#FFEB3B', // Yellow
  '#FF5722', // Red-Orange
  '#F44336', // Red
  '#E91E63', // Pink
  '#9C27B0', // Purple
  '#2196F3', // Blue
  '#4CAF50', // Green
  '#00BCD4', // Cyan
];

export const ANNOTATION_DEFAULT_COLOR = '#FFEB3B';
export const ANNOTATION_DEFAULT_STROKE_WIDTH = 2;

/** Event names */
export const EVENTS = {
  // Document lifecycle
  DOCUMENT_LOADED: 'document:loaded',
  DOCUMENT_CLOSED: 'document:closed',
  DOCUMENT_MODIFIED: 'document:modified',
  DOCUMENT_SAVED: 'document:saved',

  // Navigation
  PAGE_CHANGED: 'page:changed',
  ZOOM_CHANGED: 'zoom:changed',

  // Tabs
  TAB_OPENED: 'tab:opened',
  TAB_CLOSED: 'tab:closed',
  TAB_SWITCHED: 'tab:switched',

  // Annotations
  ANNOTATION_TOOL_SELECTED: 'annotation:tool-selected',
  ANNOTATION_CREATED: 'annotation:created',
  ANNOTATION_DELETED: 'annotation:deleted',
  ANNOTATION_UPDATED: 'annotation:updated',

  // Forms
  FORM_FIELD_CHANGED: 'form:field-changed',

  // Pages
  PAGES_REORDERED: 'pages:reordered',
  PAGES_MERGED: 'pages:merged',
  PAGES_SPLIT: 'pages:split',
  PAGE_DELETED: 'page:deleted',

  // UI
  SIDEBAR_TOGGLED: 'sidebar:toggled',
  PASSWORD_REQUIRED: 'password:required',
};

/** Form field types */
export const FORM_FIELD_TYPES = {
  TEXT: 'text',
  CHECKBOX: 'checkbox',
  RADIO: 'radio',
  DROPDOWN: 'dropdown',
  LISTBOX: 'listbox',
  SIGNATURE: 'signature',
  BUTTON: 'button',
};
