/**
 * TabManager — Manage multiple open PDF documents as tabs.
 */
import { EVENTS } from '@/utils/constants.js';

export class TabManager {
  /**
   * @param {import('@/utils/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this._eventBus = eventBus;
    /** @type {Map<string, TabEntry>} id -> { id, fileName, arrayBuffer, modified, scrollTop, currentPage, scale } */
    this._tabs = new Map();
    this._activeTabId = null;
    this._tabListEl = null;
    this._nextId = 1;
  }

  /**
   * @typedef {Object} TabEntry
   * @property {string} id
   * @property {string} fileName
   * @property {ArrayBuffer} arrayBuffer
   * @property {boolean} modified
   * @property {number} scrollTop
   * @property {number} currentPage
   * @property {number} scale
   */

  /**
   * Initialize with DOM element.
   * @param {HTMLElement} tabListEl
   */
  init(tabListEl) {
    this._tabListEl = tabListEl;
  }

  /**
   * Open a new tab for a PDF.
   * @param {string} fileName
   * @param {ArrayBuffer} arrayBuffer
   * @returns {string} tab ID
   */
  openTab(fileName, arrayBuffer) {
    const id = `tab-${this._nextId++}`;
    this._tabs.set(id, {
      id,
      fileName,
      arrayBuffer,
      modified: false,
      scrollTop: 0,
      currentPage: 1,
      scale: 1,
    });

    this._renderTabs();
    this.switchTab(id);

    this._eventBus.emit(EVENTS.TAB_OPENED, { id, fileName });
    return id;
  }

  /**
   * Close a tab.
   * @param {string} id
   */
  closeTab(id) {
    const tab = this._tabs.get(id);
    if (!tab) return;

    this._tabs.delete(id);
    this._renderTabs();

    if (this._activeTabId === id) {
      // Switch to last remaining tab or emit closed
      const remaining = [...this._tabs.keys()];
      if (remaining.length > 0) {
        this.switchTab(remaining[remaining.length - 1]);
      } else {
        this._activeTabId = null;
        this._eventBus.emit(EVENTS.TAB_CLOSED, { id, fileName: tab.fileName, lastTab: true });
      }
    } else {
      this._eventBus.emit(EVENTS.TAB_CLOSED, { id, fileName: tab.fileName, lastTab: false });
    }
  }

  /**
   * Switch to a tab.
   * @param {string} id
   */
  switchTab(id) {
    if (!this._tabs.has(id)) return;
    const prevId = this._activeTabId;

    // Save the current tab's view state before switching away
    if (prevId && this._tabs.has(prevId)) {
      this._eventBus.emit('tab:save-state', { id: prevId });
    }

    this._activeTabId = id;
    this._updateActiveTabUI();

    const tab = this._tabs.get(id);
    this._eventBus.emit(EVENTS.TAB_SWITCHED, {
      id,
      fileName: tab.fileName,
      arrayBuffer: tab.arrayBuffer,
      prevTabId: prevId,
    });
  }

  /**
   * Mark a tab as modified.
   * @param {string} [id] - defaults to active tab
   */
  setModified(id) {
    const tabId = id || this._activeTabId;
    const tab = this._tabs.get(tabId);
    if (tab) {
      tab.modified = true;
      this._renderTabs();
      this._eventBus.emit(EVENTS.DOCUMENT_MODIFIED, { id: tabId });
    }
  }

  /**
   * Mark a tab as saved (not modified).
   * @param {string} [id]
   * @param {ArrayBuffer} [newBuffer] - updated PDF bytes
   */
  setSaved(id, newBuffer) {
    const tabId = id || this._activeTabId;
    const tab = this._tabs.get(tabId);
    if (tab) {
      tab.modified = false;
      if (newBuffer) tab.arrayBuffer = newBuffer;
      this._renderTabs();
    }
  }

  /**
   * Save viewport state for a tab (so we can restore when switching back).
   */
  saveViewState(id, { scrollTop, currentPage, scale }) {
    const tab = this._tabs.get(id || this._activeTabId);
    if (tab) {
      if (scrollTop !== undefined) tab.scrollTop = scrollTop;
      if (currentPage !== undefined) tab.currentPage = currentPage;
      if (scale !== undefined) tab.scale = scale;
    }
  }

  /**
   * Get the active tab entry.
   * @returns {TabEntry|null}
   */
  getActiveTab() {
    return this._activeTabId ? this._tabs.get(this._activeTabId) || null : null;
  }

  /** @returns {string|null} */
  get activeTabId() { return this._activeTabId; }

  /** @returns {number} */
  get tabCount() { return this._tabs.size; }

  /**
   * Check if any tabs are modified.
   * @returns {boolean}
   */
  hasUnsavedChanges() {
    for (const tab of this._tabs.values()) {
      if (tab.modified) return true;
    }
    return false;
  }

  /**
   * Get all tabs.
   * @returns {TabEntry[]}
   */
  getAllTabs() {
    return [...this._tabs.values()];
  }

  // --- Internal rendering ---

  _renderTabs() {
    if (!this._tabListEl) return;
    this._tabListEl.innerHTML = '';

    for (const tab of this._tabs.values()) {
      const tabEl = document.createElement('button');
      tabEl.className = `tab${tab.id === this._activeTabId ? ' tab--active' : ''}${tab.modified ? ' tab--modified' : ''}`;
      tabEl.dataset.tabId = tab.id;

      tabEl.innerHTML = `
        <svg class="tab__icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
        </svg>
        <span class="tab__title" title="${tab.fileName}">${tab.fileName}</span>
        <span class="tab__modified"></span>
        <button class="tab__close" title="Close tab">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      `;

      tabEl.addEventListener('click', (e) => {
        if (e.target.closest('.tab__close')) {
          this.closeTab(tab.id);
        } else {
          this.switchTab(tab.id);
        }
      });

      this._tabListEl.appendChild(tabEl);
    }
  }

  _updateActiveTabUI() {
    if (!this._tabListEl) return;
    for (const el of this._tabListEl.querySelectorAll('.tab')) {
      el.classList.toggle('tab--active', el.dataset.tabId === this._activeTabId);
    }
  }
}
