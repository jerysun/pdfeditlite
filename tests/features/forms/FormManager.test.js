import { describe, it, expect, beforeEach } from 'vitest';
import { FormManager } from '../../../src/features/forms/FormManager.js';
import { EventBus } from '../../../src/utils/EventBus.js';
import { FORM_FIELD_TYPES } from '../../../src/utils/constants.js';

describe('FormManager', () => {
  let bus, formManager;

  beforeEach(() => {
    bus = new EventBus();
    // We need a minimal mock for PDFViewerEngine
    const mockEngine = {
      getPageElement: () => null,
    };
    formManager = new FormManager(bus, mockEngine);
  });

  it('should start with no fields', () => {
    expect(formManager.hasFields).toBe(false);
    expect(formManager.isActive).toBe(false);
    expect(formManager.getAllFields().size).toBe(0);
  });

  it('should return empty field values when no fields exist', () => {
    const values = formManager.getFieldValues();
    expect(values.size).toBe(0);
  });

  it('should clear fields', () => {
    formManager.clear();
    expect(formManager.hasFields).toBe(false);
    expect(formManager.isActive).toBe(false);
  });
});
