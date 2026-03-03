# PDFEditLite — Implementation Plan

A self-hosted, offline-capable, single-page web application for viewing and editing PDF files, built with **pdf.js** (rendering) and **pdf-lib** (manipulation), styled to look and feel like **Adobe Acrobat**.

---

## User Review Required

> [!IMPORTANT]
> **In-place text editing** (a "Hard" tier feature) is extremely complex with open-source tools. pdf-lib can add new text but cannot reflow existing text like a word processor. The MVP will support adding/overlaying text via text annotations; true in-place text reflow is deferred to a future phase.

> [!IMPORTANT]
> **Encrypted PDF support** requires the user to enter the password. pdf.js handles rendering of password-protected PDFs natively, and pdf-lib can work with the decrypted bytes. However, re-encrypting after edits is not supported by pdf-lib — edited files will be saved unencrypted.

> [!WARNING]
> **Embedded multimedia** — pdf.js renders embedded video/audio play buttons but actual playback support is limited and browser-dependent. We will render what pdf.js supports and show a placeholder for unsupported media, matching Acrobat's graceful degradation.

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Build tool | **Vite** | Fast dev server, ES module bundling, offline-friendly |
| PDF rendering | **pdf.js** (pdfjs-dist) | Render PDF pages to canvas, display annotations, form fields |
| PDF manipulation | **pdf-lib** | Merge, split, annotations, form filling, save modified PDFs |
| Unit testing | **Vitest** | Fast Vite-native test runner |
| Styling | **Vanilla CSS** | Custom Adobe Acrobat-inspired UI |
| Fonts | **Google Fonts (Inter)** | Clean, professional typography |

---

## Proposed Changes

### Phase 1 — Project Scaffolding

#### [NEW] [package.json](file:///c:/Users/jerys/antig/PDFEditLite/package.json)
- Vite + pdfjs-dist + pdf-lib + vitest dependencies
- Scripts: `dev`, `build`, `preview`, `test`

#### [NEW] [vite.config.js](file:///c:/Users/jerys/antig/PDFEditLite/vite.config.js)
- Configure Vite for SPA, set up pdf.js worker path alias

#### [NEW] [index.html](file:///c:/Users/jerys/antig/PDFEditLite/index.html)
- Entry point HTML with root app container, meta tags, Google Fonts link

---

### Phase 2 — Core UI Shell (Adobe Acrobat Look & Feel)

#### [NEW] [src/styles/index.css](file:///c:/Users/jerys/antig/PDFEditLite/src/styles/index.css)
- Global reset, CSS custom properties (Acrobat color palette: dark toolbar `#323639`, sidebar `#f7f7f7`, accent blue `#1473e6`)
- Typography with Inter font

#### [NEW] [src/styles/toolbar.css](file:///c:/Users/jerys/antig/PDFEditLite/src/styles/toolbar.css)
- Top toolbar (dark bar with icon buttons for open, save, print, undo/redo)
- Floating context toolbars for annotations

#### [NEW] [src/styles/sidebar.css](file:///c:/Users/jerys/antig/PDFEditLite/src/styles/sidebar.css)
- Left sidebar with page thumbnails, bookmarks panel
- Collapsible with smooth transitions

#### [NEW] [src/styles/viewer.css](file:///c:/Users/jerys/antig/PDFEditLite/src/styles/viewer.css)
- Central PDF viewing area with scroll container
- Page shadows, zoom styling

#### [NEW] [src/styles/tabs.css](file:///c:/Users/jerys/antig/PDFEditLite/src/styles/tabs.css)
- Tab bar for multiple open PDFs (Acrobat-style tabs below toolbar)

---

### Phase 3 — PDF Viewing Engine

#### [NEW] [src/core/PDFViewerEngine.js](file:///c:/Users/jerys/antig/PDFEditLite/src/core/PDFViewerEngine.js)
- Wraps pdf.js API: load document, render pages to canvases
- Virtual scrolling for 500+ page performance (only render visible pages + buffer)
- Zoom controls (fit width, fit page, percentage)
- Page navigation (go-to-page, prev/next)
- Password prompt for encrypted PDFs

#### [NEW] [src/core/ThumbnailRenderer.js](file:///c:/Users/jerys/antig/PDFEditLite/src/core/ThumbnailRenderer.js)
- Render low-res thumbnails for sidebar
- Lazy loading with IntersectionObserver for performance

#### [NEW] [src/core/TabManager.js](file:///c:/Users/jerys/antig/PDFEditLite/src/core/TabManager.js)
- Track multiple open PDFs, switch active document
- Memory management — unload inactive documents

---

### Phase 4 — Annotations (Medium Tier)

#### [NEW] [src/features/annotations/AnnotationManager.js](file:///c:/Users/jerys/antig/PDFEditLite/src/features/annotations/AnnotationManager.js)
- Coordinate annotation creation, selection, deletion
- Support types: highlight, sticky note, freehand drawing, rectangle, ellipse, line, text box
- Render annotation overlays on canvas using an SVG/Canvas layer on top of the PDF page

#### [NEW] [src/features/annotations/AnnotationToolbar.js](file:///c:/Users/jerys/antig/PDFEditLite/src/features/annotations/AnnotationToolbar.js)
- Floating toolbar for annotation tools with color/size pickers

#### [NEW] [src/features/annotations/AnnotationSerializer.js](file:///c:/Users/jerys/antig/PDFEditLite/src/features/annotations/AnnotationSerializer.js)
- Persist annotations back into PDF using pdf-lib
- Serialize highlight, drawing, text annotations as PDF annotation objects

---

### Phase 5 — Form Filling (Medium Tier)

#### [NEW] [src/features/forms/FormManager.js](file:///c:/Users/jerys/antig/PDFEditLite/src/features/forms/FormManager.js)
- Detect and render interactive form fields (text input, checkbox, radio, dropdown, signature placeholder)
- Position HTML form elements over the PDF canvas aligned to field coordinates
- Save filled form data back into PDF via pdf-lib

#### [NEW] [src/features/forms/FormFieldRenderer.js](file:///c:/Users/jerys/antig/PDFEditLite/src/features/forms/FormFieldRenderer.js)
- Map PDF AcroForm field types to styled HTML inputs
- Handle field validation (required, format)

---

### Phase 6 — Merge & Split Pages (Medium Tier)

#### [NEW] [src/features/pages/PageManager.js](file:///c:/Users/jerys/antig/PDFEditLite/src/features/pages/PageManager.js)
- Merge: combine pages from multiple open PDFs into one document
- Split: extract selected pages into a new PDF
- Reorder: drag-and-drop page reordering in thumbnail sidebar
- Delete: remove selected pages
- All operations via pdf-lib

#### [NEW] [src/features/pages/MergeDialog.js](file:///c:/Users/jerys/antig/PDFEditLite/src/features/pages/MergeDialog.js)
- Modal UI for selecting source PDFs and page ranges

#### [NEW] [src/features/pages/SplitDialog.js](file:///c:/Users/jerys/antig/PDFEditLite/src/features/pages/SplitDialog.js)
- Modal UI for specifying split ranges

---

### Phase 7 — Save & Export

#### [NEW] [src/core/SaveManager.js](file:///c:/Users/jerys/antig/PDFEditLite/src/core/SaveManager.js)
- Save edited PDF (annotations + form data + page changes) via pdf-lib
- Download as file using Blob + anchor tag
- Track dirty state for unsaved-changes warnings

---

### Phase 8 — App Entry Point & Wiring

#### [NEW] [src/main.js](file:///c:/Users/jerys/antig/PDFEditLite/src/main.js)
- Initialize app, wire together all managers
- Set up event bus for cross-component communication
- Handle file drag-and-drop onto the app

#### [NEW] [src/utils/EventBus.js](file:///c:/Users/jerys/antig/PDFEditLite/src/utils/EventBus.js)
- Lightweight pub/sub event system for decoubled component communication

#### [NEW] [src/utils/constants.js](file:///c:/Users/jerys/antig/PDFEditLite/src/utils/constants.js)
- Shared constants (zoom levels, default colors, toolbar icons)

---

### Phase 9 — Unit Tests

#### [NEW] [tests/core/PDFViewerEngine.test.js](file:///c:/Users/jerys/antig/PDFEditLite/tests/core/PDFViewerEngine.test.js)
- Test page loading, zoom calculation, navigation logic

#### [NEW] [tests/core/TabManager.test.js](file:///c:/Users/jerys/antig/PDFEditLite/tests/core/TabManager.test.js)
- Test tab open/close/switch, memory cleanup

#### [NEW] [tests/features/annotations/AnnotationSerializer.test.js](file:///c:/Users/jerys/antig/PDFEditLite/tests/features/annotations/AnnotationSerializer.test.js)
- Test annotation serialization to PDF format

#### [NEW] [tests/features/forms/FormManager.test.js](file:///c:/Users/jerys/antig/PDFEditLite/tests/features/forms/FormManager.test.js)
- Test form field detection, value persistence

#### [NEW] [tests/features/pages/PageManager.test.js](file:///c:/Users/jerys/antig/PDFEditLite/tests/features/pages/PageManager.test.js)
- Test merge, split, reorder, delete operations

#### [NEW] [tests/utils/EventBus.test.js](file:///c:/Users/jerys/antig/PDFEditLite/tests/utils/EventBus.test.js)
- Test pub/sub, unsubscribe, once

---

## Implementation Order

The phases above will be implemented sequentially so each builds on the last:

| Order | Phase | Depends On |
|---|---|---|
| 1 | Project Scaffolding | — |
| 2 | Core UI Shell | Phase 1 |
| 3 | PDF Viewing Engine | Phase 1, 2 |
| 4 | Annotations | Phase 3 |
| 5 | Form Filling | Phase 3 |
| 6 | Merge & Split | Phase 3 |
| 7 | Save & Export | Phase 4, 5, 6 |
| 8 | App Wiring & Polish | All above |
| 9 | Unit Tests | All above |

---

## Verification Plan

### Automated Tests (Vitest)

Run all unit tests with:
```bash
cd c:\Users\jerys\antig\PDFEditLite
npx vitest run
```

Tests will cover:
- **PDFViewerEngine**: page count parsing, zoom level calculations, page navigation boundaries
- **TabManager**: open/close/switch tabs, active document tracking
- **AnnotationSerializer**: correct PDF annotation object generation for each type
- **FormManager**: field detection from mock form data, value read/write
- **PageManager**: merge page count correctness, split range validation, reorder index mapping
- **EventBus**: subscribe/publish/unsubscribe lifecycle

### Manual Verification (Browser)

Run the dev server:
```bash
cd c:\Users\jerys\antig\PDFEditLite
npm run dev
```

Then verify in Chrome/Edge/Firefox:
1. **Open a PDF** — drag-and-drop or file dialog, confirm pages render correctly
2. **Navigate** — page prev/next, go-to-page, thumbnail click-to-navigate
3. **Zoom** — fit width, fit page, 50%–200%, verify no blurriness
4. **Tabs** — open multiple PDFs, switch between them
5. **Annotations** — add highlight, sticky note, freehand drawing; verify they persist after save & re-open
6. **Form filling** — open a PDF with form fields, fill values, save, re-open and confirm
7. **Merge/Split** — merge two PDFs, split pages out, verify page counts
8. **500-page PDF** — open a large document, verify smooth scrolling (no lag, virtual rendering works)
9. **Password PDF** — open an encrypted PDF, enter password, verify rendering
10. **Offline** — disconnect network, confirm app still works fully

> [!TIP]
> Jerry — if you have specific sample PDFs you'd like tested (forms, large documents, encrypted files), please share them so I can include them in verification.
