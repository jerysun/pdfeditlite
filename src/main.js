/**
 * main.js — PDFEditLite application entry point.
 * Wires together all managers and sets up event handling.
 */

// Styles
import './styles/index.css';
import './styles/toolbar.css';
import './styles/sidebar.css';
import './styles/viewer.css';
import './styles/tabs.css';

// Core
import { EventBus } from './utils/EventBus.js';
import { EVENTS } from './utils/constants.js';
import { PDFViewerEngine } from './core/PDFViewerEngine.js';
import { ThumbnailRenderer } from './core/ThumbnailRenderer.js';
import { TabManager } from './core/TabManager.js';
import { SaveManager } from './core/SaveManager.js';

// Features
import { AnnotationManager } from './features/annotations/AnnotationManager.js';
import { AnnotationToolbar } from './features/annotations/AnnotationToolbar.js';
import { FormManager } from './features/forms/FormManager.js';
import { PageManager } from './features/pages/PageManager.js';

// --- Initialize ---
const eventBus = new EventBus();
const viewerEngine = new PDFViewerEngine(eventBus);
const thumbnailRenderer = new ThumbnailRenderer(eventBus);
const tabManager = new TabManager(eventBus);
const saveManager = new SaveManager(eventBus);
const annotationManager = new AnnotationManager(eventBus, viewerEngine);
const annotationToolbar = new AnnotationToolbar(annotationManager);
const formManager = new FormManager(eventBus, viewerEngine);
const pageManager = new PageManager(eventBus);

// --- DOM references ---
const fileInput = document.getElementById('file-input');
const btnOpen = document.getElementById('btn-open');
const btnWelcomeOpen = document.getElementById('btn-welcome-open');
const btnSave = document.getElementById('btn-save');
const btnPrint = document.getElementById('btn-print');
const btnPrevPage = document.getElementById('btn-prev-page');
const btnNextPage = document.getElementById('btn-next-page');
const inputPage = document.getElementById('input-page');
const totalPagesEl = document.getElementById('total-pages');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');
const selectZoom = document.getElementById('select-zoom');
const btnAnnotate = document.getElementById('btn-annotate');
const btnForms = document.getElementById('btn-forms');
const btnPages = document.getElementById('btn-pages');
const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
const sidebar = document.getElementById('sidebar');
const viewerContainer = document.getElementById('viewer-container');
const viewerPages = document.getElementById('viewer-pages');
const thumbnailContainer = document.getElementById('thumbnail-container');
const tabList = document.getElementById('tab-list');
const welcomeScreen = document.getElementById('welcome-screen');
const annotationToolbarEl = document.getElementById('annotation-toolbar');

// Password dialog
const passwordDialog = document.getElementById('password-dialog');
const inputPassword = document.getElementById('input-password');
const btnPasswordOk = document.getElementById('btn-password-ok');
const btnPasswordCancel = document.getElementById('btn-password-cancel');

// Merge dialog
const mergeDialog = document.getElementById('merge-dialog');
const mergeFileList = document.getElementById('merge-file-list');
const btnMergeAdd = document.getElementById('btn-merge-add');
const btnMergeCancel = document.getElementById('btn-merge-cancel');
const btnMergeOk = document.getElementById('btn-merge-ok');

// Split dialog
const splitDialog = document.getElementById('split-dialog');
const inputSplitRange = document.getElementById('input-split-range');
const btnSplitCancel = document.getElementById('btn-split-cancel');
const btnSplitOk = document.getElementById('btn-split-ok');

// --- Init components ---
viewerEngine.init(viewerContainer, viewerPages);
thumbnailRenderer.init(thumbnailContainer);
tabManager.init(tabList);
annotationToolbar.init(annotationToolbarEl);

// --- Helper: enable/disable toolbar when PDF is loaded/closed ---
function setToolbarEnabled(enabled) {
  const toggleable = [
    btnSave, btnPrint, btnPrevPage, btnNextPage, inputPage,
    btnZoomIn, btnZoomOut, selectZoom, btnAnnotate, btnForms, btnPages,
  ];
  for (const el of toggleable) {
    if (el) el.disabled = !enabled;
  }
}

function showWelcomeScreen(show) {
  if (welcomeScreen) welcomeScreen.style.display = show ? 'flex' : 'none';
  if (viewerPages) viewerPages.style.display = show ? 'none' : 'flex';
}

// --- Open PDF ---
async function openPDFFiles(files) {
  for (const file of files) {
    if (!file.name.toLowerCase().endsWith('.pdf')) continue;
    const arrayBuffer = await file.arrayBuffer();
    tabManager.openTab(file.name, arrayBuffer);
  }
}

btnOpen?.addEventListener('click', () => fileInput?.click());
btnWelcomeOpen?.addEventListener('click', () => fileInput?.click());
fileInput?.addEventListener('change', (e) => {
  if (e.target.files.length > 0) {
    openPDFFiles([...e.target.files]);
    e.target.value = ''; // reset
  }
});

// --- Drag & Drop ---
viewerContainer?.addEventListener('dragover', (e) => {
  e.preventDefault();
  viewerContainer.classList.add('viewer--drag-over');
});

viewerContainer?.addEventListener('dragleave', (e) => {
  if (!viewerContainer.contains(e.relatedTarget)) {
    viewerContainer.classList.remove('viewer--drag-over');
  }
});

viewerContainer?.addEventListener('drop', (e) => {
  e.preventDefault();
  viewerContainer.classList.remove('viewer--drag-over');
  const files = [...e.dataTransfer.files].filter((f) => f.name.toLowerCase().endsWith('.pdf'));
  if (files.length > 0) openPDFFiles(files);
});

// Also handle drag-over on the whole body for welcome screen
document.body.addEventListener('dragover', (e) => e.preventDefault());
document.body.addEventListener('drop', (e) => {
  e.preventDefault();
  const files = [...e.dataTransfer.files].filter((f) => f.name.toLowerCase().endsWith('.pdf'));
  if (files.length > 0) openPDFFiles(files);
});

// --- Tab events ---

// Save view state before leaving a tab
eventBus.on('tab:save-state', ({ id }) => {
  tabManager.saveViewState(id, {
    scrollTop: viewerContainer?.scrollTop || 0,
    currentPage: viewerEngine.currentPage,
    scale: viewerEngine.scale,
  });
});

eventBus.on(EVENTS.TAB_SWITCHED, async ({ id, fileName, arrayBuffer }) => {
  showWelcomeScreen(false);
  setToolbarEnabled(true);
  annotationManager.clearAll();
  formManager.clear();

  try {
    await viewerEngine.loadDocument(arrayBuffer, fileName);
    await thumbnailRenderer.generate(viewerEngine.pdfDoc);

    // Detect form fields
    await formManager.detectFields(viewerEngine.pdfDoc);
    if (formManager.hasFields) {
      // Auto-render form fields when switching to a tab with forms
      formManager.renderFields();
    }

    updatePageInfo();
    updateZoomInfo();
  } catch (err) {
    console.error('[main] Error loading document:', err);
  }
});

eventBus.on(EVENTS.TAB_CLOSED, ({ lastTab }) => {
  if (lastTab) {
    viewerEngine.closeDocument();
    thumbnailRenderer.clear();
    annotationManager.clearAll();
    formManager.clear();
    showWelcomeScreen(true);
    setToolbarEnabled(false);
    updatePageInfo();
  }
});

// --- Password handling ---
eventBus.on(EVENTS.PASSWORD_REQUIRED, ({ resolve, reject }) => {
  passwordDialog?.showModal();
  inputPassword.value = '';
  inputPassword.focus();

  const handleOk = () => {
    passwordDialog?.close();
    resolve(inputPassword.value);
    cleanup();
  };

  const handleCancel = () => {
    passwordDialog?.close();
    reject();
    cleanup();
  };

  const handleKeydown = (e) => {
    if (e.key === 'Enter') handleOk();
    if (e.key === 'Escape') handleCancel();
  };

  function cleanup() {
    btnPasswordOk?.removeEventListener('click', handleOk);
    btnPasswordCancel?.removeEventListener('click', handleCancel);
    inputPassword?.removeEventListener('keydown', handleKeydown);
  }

  btnPasswordOk?.addEventListener('click', handleOk);
  btnPasswordCancel?.addEventListener('click', handleCancel);
  inputPassword?.addEventListener('keydown', handleKeydown);
});

// --- Navigation ---
btnPrevPage?.addEventListener('click', () => viewerEngine.prevPage());
btnNextPage?.addEventListener('click', () => viewerEngine.nextPage());
inputPage?.addEventListener('change', () => {
  const pageNum = parseInt(inputPage.value, 10);
  if (!isNaN(pageNum)) viewerEngine.goToPage(pageNum);
});
inputPage?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const pageNum = parseInt(inputPage.value, 10);
    if (!isNaN(pageNum)) viewerEngine.goToPage(pageNum);
  }
});

eventBus.on(EVENTS.PAGE_CHANGED, ({ page, total }) => {
  if (inputPage) inputPage.value = page;
  if (totalPagesEl) totalPagesEl.textContent = total;
});

eventBus.on('thumbnail:clicked', ({ page }) => {
  viewerEngine.goToPage(page);
});

function updatePageInfo() {
  if (inputPage) inputPage.value = viewerEngine.currentPage;
  if (totalPagesEl) totalPagesEl.textContent = viewerEngine.totalPages;
  if (inputPage) inputPage.max = viewerEngine.totalPages;
}

// --- Zoom ---
btnZoomIn?.addEventListener('click', () => {
  viewerEngine.zoomIn();
  updateZoomInfo();
});
btnZoomOut?.addEventListener('click', () => {
  viewerEngine.zoomOut();
  updateZoomInfo();
});
selectZoom?.addEventListener('change', () => {
  viewerEngine.setZoom(selectZoom.value);
  updateZoomInfo();
});

eventBus.on(EVENTS.ZOOM_CHANGED, () => updateZoomInfo());

function updateZoomInfo() {
  if (!selectZoom) return;
  const scale = viewerEngine.scale;
  const pct = Math.round(scale * 100);
  // Check if a preset matches
  let matched = false;
  for (const opt of selectZoom.options) {
    if (parseFloat(opt.value) === scale) {
      selectZoom.value = opt.value;
      matched = true;
      break;
    }
  }
  if (!matched) {
    // Set custom value display
    selectZoom.value = '1'; // fallback
  }
}

// --- Sidebar toggle ---
btnToggleSidebar?.addEventListener('click', () => {
  sidebar?.classList.toggle('sidebar--collapsed');
  eventBus.emit(EVENTS.SIDEBAR_TOGGLED, {
    collapsed: sidebar?.classList.contains('sidebar--collapsed'),
  });
});

// --- Annotations ---
btnAnnotate?.addEventListener('click', () => {
  annotationToolbar.toggle();
  btnAnnotate.classList.toggle('toolbar__btn--active');
});

// --- Forms ---
btnForms?.addEventListener('click', () => {
  if (formManager.isActive) {
    formManager.clear();
    btnForms?.classList.remove('toolbar__btn--active');
  } else if (viewerEngine.pdfDoc) {
    formManager.detectFields(viewerEngine.pdfDoc).then(() => {
      formManager.renderFields();
      btnForms?.classList.add('toolbar__btn--active');
    });
  }
});

// --- Pages (Merge/Split) ---
let mergeBuffers = [];

btnPages?.addEventListener('click', () => {
  // Show a simple context menu or directly the split dialog
  const hasMultipleTabs = tabManager.tabCount > 1;
  if (hasMultipleTabs) {
    // Show merge option
    mergeBuffers = tabManager.getAllTabs().map((t) => ({
      name: t.fileName,
      buffer: t.arrayBuffer,
    }));
    mergeFileList.innerHTML = mergeBuffers
      .map((f, i) => `<div style="padding:4px 8px;display:flex;align-items:center;gap:8px">
        <input type="checkbox" id="merge-${i}" checked>
        <label for="merge-${i}">${f.name}</label>
      </div>`).join('');
    mergeDialog?.showModal();
  } else {
    // Show split dialog
    splitDialog?.showModal();
    inputSplitRange.value = '';
    inputSplitRange.focus();
  }
});

// Merge dialog
btnMergeCancel?.addEventListener('click', () => mergeDialog?.close());
btnMergeOk?.addEventListener('click', async () => {
  const checkboxes = mergeFileList.querySelectorAll('input[type="checkbox"]');
  const selectedBuffers = [];
  checkboxes.forEach((cb, i) => {
    if (cb.checked) selectedBuffers.push(mergeBuffers[i].buffer);
  });

  if (selectedBuffers.length < 2) {
    alert('Please select at least 2 PDFs to merge.');
    return;
  }

  try {
    const mergedBytes = await pageManager.merge(selectedBuffers);
    mergeDialog?.close();
    // Open merged PDF in a new tab
    tabManager.openTab('merged.pdf', mergedBytes.buffer);
  } catch (err) {
    alert('Error merging PDFs: ' + err.message);
  }
});

// Split dialog
btnSplitCancel?.addEventListener('click', () => splitDialog?.close());
btnSplitOk?.addEventListener('click', async () => {
  const rangeStr = inputSplitRange.value;
  if (!rangeStr.trim()) return;

  const pages = PageManager.parsePageRange(rangeStr, viewerEngine.totalPages);
  if (pages.length === 0) {
    alert('Invalid page range. Please use format like: 1-3, 5, 7-10');
    return;
  }

  try {
    const ab = viewerEngine.arrayBuffer;
    const splitBytes = await pageManager.split(ab, pages);
    splitDialog?.close();
    tabManager.openTab(`split_${rangeStr.replace(/\s/g, '')}.pdf`, splitBytes.buffer);
  } catch (err) {
    alert('Error splitting PDF: ' + err.message);
  }
});

// --- Save ---
btnSave?.addEventListener('click', async () => {
  if (!viewerEngine.pdfDoc) return;

  try {
    const bytes = await saveManager.save(
      viewerEngine.pdfDoc,
      viewerEngine.fileName,
      formManager,
      annotationManager.getAllAnnotations(),
    );
    tabManager.setSaved(null, bytes.buffer);
  } catch (err) {
    alert('Error saving PDF: ' + err.message);
    console.error('[main] Save error:', err);
  }
});

// --- Print ---
btnPrint?.addEventListener('click', () => {
  window.print();
});

// --- Keyboard shortcuts ---
document.addEventListener('keydown', (e) => {
  // Ctrl+O — Open
  if (e.ctrlKey && e.key === 'o') {
    e.preventDefault();
    fileInput?.click();
  }
  // Ctrl+S — Save
  if (e.ctrlKey && e.key === 's') {
    e.preventDefault();
    btnSave?.click();
  }
  // Ctrl+P — Print
  if (e.ctrlKey && e.key === 'p') {
    e.preventDefault();
    btnPrint?.click();
  }
  // Ctrl+W — Close tab
  if (e.ctrlKey && e.key === 'w') {
    e.preventDefault();
    if (tabManager.activeTabId) {
      tabManager.closeTab(tabManager.activeTabId);
    }
  }
  // Arrow left/right — page navigation (only when not in input)
  if (!e.target.closest('input, textarea, select')) {
    if (e.key === 'ArrowLeft') viewerEngine.prevPage();
    if (e.key === 'ArrowRight') viewerEngine.nextPage();
  }
  // +/- zoom
  if (e.ctrlKey && (e.key === '=' || e.key === '+')) {
    e.preventDefault();
    viewerEngine.zoomIn();
    updateZoomInfo();
  }
  if (e.ctrlKey && e.key === '-') {
    e.preventDefault();
    viewerEngine.zoomOut();
    updateZoomInfo();
  }
});

// --- Unsaved changes warning ---
window.addEventListener('beforeunload', (e) => {
  if (saveManager.isDirty || tabManager.hasUnsavedChanges()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// --- Mark dirty on form/annotation changes ---
eventBus.on(EVENTS.FORM_FIELD_CHANGED, () => {
  tabManager.setModified();
});
eventBus.on(EVENTS.ANNOTATION_CREATED, () => {
  tabManager.setModified();
});
eventBus.on(EVENTS.ANNOTATION_DELETED, () => {
  tabManager.setModified();
});

// --- Initial state ---
showWelcomeScreen(true);
setToolbarEnabled(false);

console.log('[PDFEditLite] Application initialized.');
