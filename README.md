# PDFEditLite

## 1. Purpose
To develop a simple but still powerful enough acrobat style pdf editor.

## 2. Easy Parts
- **Viewing PDFs** — Libraries like pdf.js (JavaScript) or PyMuPDF/pdfplumber (Python) handle rendering well out of the box.
- **Basic UI** — Building a file-open dialog, page navigator, zoom controls.

## 3. Medium Difficulty
- **Annotations** — Adding highlights, sticky notes, drawing shapes on top of PDFs.
- **Form filling** — Reading and filling existing PDF form fields (AcroForms).
- **Merging/splitting pages** — Libraries like pypdf or pdf-lib make this manageable.

## 4. Hard Parts
- **Text editing in-place** — PDFs don't store text like Word docs. Text is positioned absolutely with embedded fonts. Editing and re-flowing it is extremely complex.
- **Font embedding** — You need to embed the exact font or text will render incorrectly.
- **PDF spec compliance** — The PDF spec (ISO 32000) is 1,000 pages. Edge cases are everywhere.
- **Signature support** — Cryptographic signing is a whole domain in itself.
- **OCR for scanned PDFs** — Requires integrating tools like Tesseract.