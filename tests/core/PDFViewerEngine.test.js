import { describe, it, expect, beforeEach } from 'vitest';
import { PDFViewerEngine } from '../../src/core/PDFViewerEngine.js';
import { EventBus } from '../../src/utils/EventBus.js';
import { ZOOM_DEFAULT, ZOOM_MIN, ZOOM_MAX, ZOOM_STEP } from '../../src/utils/constants.js';

describe('PDFViewerEngine', () => {
  let bus, engine;

  beforeEach(() => {
    bus = new EventBus();
    engine = new PDFViewerEngine(bus);
  });

  describe('initial state', () => {
    it('should have default values', () => {
      expect(engine.currentPage).toBe(1);
      expect(engine.totalPages).toBe(0);
      expect(engine.scale).toBe(ZOOM_DEFAULT);
      expect(engine.fileName).toBe('');
      expect(engine.arrayBuffer).toBeNull();
      expect(engine.pdfDoc).toBeNull();
    });
  });

  describe('zoom calculations', () => {
    it('should clamp zoom to minimum', () => {
      engine.setZoom(0.01);
      expect(engine.scale).toBe(ZOOM_MIN);
    });

    it('should clamp zoom to maximum', () => {
      engine.setZoom(100);
      expect(engine.scale).toBe(ZOOM_MAX);
    });

    it('should accept valid zoom levels', () => {
      engine.setZoom(1.5);
      expect(engine.scale).toBe(1.5);
    });

    it('should ignore NaN zoom values', () => {
      engine.setZoom('abc');
      expect(engine.scale).toBe(ZOOM_DEFAULT);
    });
  });

  describe('navigation without document', () => {
    it('should not throw when navigating without a document', () => {
      expect(() => engine.goToPage(5)).not.toThrow();
      expect(() => engine.prevPage()).not.toThrow();
      expect(() => engine.nextPage()).not.toThrow();
    });
  });

  describe('getPageDimensions', () => {
    it('should return null for invalid page numbers', () => {
      expect(engine.getPageDimensions(1)).toBeNull();
      expect(engine.getPageDimensions(0)).toBeNull();
      expect(engine.getPageDimensions(-1)).toBeNull();
    });
  });

  describe('getPageElement', () => {
    it('should return null when no viewer is initialized', () => {
      expect(engine.getPageElement(1)).toBeNull();
    });
  });

  describe('closeDocument', () => {
    it('should reset state when closing without a document', () => {
      engine.closeDocument();
      expect(engine.totalPages).toBe(0);
      expect(engine.currentPage).toBe(1);
      expect(engine.arrayBuffer).toBeNull();
    });
  });
});
