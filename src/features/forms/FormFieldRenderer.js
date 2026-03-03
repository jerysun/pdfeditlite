/**
 * FormFieldRenderer — Save form field values back into a PDF using pdf-lib.
 */
import { PDFDocument } from 'pdf-lib';

export class FormFieldRenderer {
  /**
   * Save filled form values into the PDF.
   * @param {ArrayBuffer} pdfBytes — original PDF bytes
   * @param {Map<string, any>} fieldValues — name -> value
   * @returns {Promise<Uint8Array>} modified PDF bytes
   */
  static async saveFormData(pdfBytes, fieldValues) {
    const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const form = pdfDoc.getForm();

    for (const [name, value] of fieldValues) {
      try {
        FormFieldRenderer._setFieldValue(form, name, value);
      } catch (err) {
        console.warn(`[FormFieldRenderer] Could not set field "${name}":`, err.message);
      }
    }

    return pdfDoc.save({ useObjectStreams: false });
  }

  /**
   * Set a single field value.
   */
  static _setFieldValue(form, name, value) {
    // Try each field type
    try {
      const textField = form.getTextField(name);
      textField.setText(String(value || ''));
      return;
    } catch { /* not a text field */ }

    try {
      const checkBox = form.getCheckBox(name);
      if (value === true || value === 'Yes' || value === 'On') {
        checkBox.check();
      } else {
        checkBox.uncheck();
      }
      return;
    } catch { /* not a checkbox */ }

    try {
      const radioGroup = form.getRadioGroup(name);
      if (value) {
        radioGroup.select(String(value));
      }
      return;
    } catch { /* not a radio group */ }

    try {
      const dropdown = form.getDropdown(name);
      if (value) {
        dropdown.select(String(value));
      }
      return;
    } catch { /* not a dropdown */ }

    // If we get here, the field type is unsupported
    console.warn(`[FormFieldRenderer] Unsupported field type for "${name}"`);
  }

  /**
   * Validate required fields.
   * @param {Map<string, any>} fieldValues
   * @param {string[]} requiredFields
   * @returns {{valid: boolean, missing: string[]}}
   */
  static validateRequired(fieldValues, requiredFields) {
    const missing = [];
    for (const name of requiredFields) {
      const val = fieldValues.get(name);
      if (val === undefined || val === null || val === '') {
        missing.push(name);
      }
    }
    return { valid: missing.length === 0, missing };
  }
}
