import { describe, it, expect, beforeEach } from 'vitest';
import { AnnotationSerializer } from '../../../src/features/annotations/AnnotationSerializer.js';
import { ANNOTATION_TYPES } from '../../../src/utils/constants.js';

describe('AnnotationSerializer', () => {
  describe('_hexToRgb', () => {
    it('should convert hex colors to RGB values', () => {
      const result = AnnotationSerializer._hexToRgb('#FF0000');
      expect(result.red).toBeCloseTo(1, 2);
      expect(result.green).toBeCloseTo(0, 2);
      expect(result.blue).toBeCloseTo(0, 2);
    });

    it('should handle blue correctly', () => {
      const result = AnnotationSerializer._hexToRgb('#0000FF');
      expect(result.red).toBeCloseTo(0, 2);
      expect(result.green).toBeCloseTo(0, 2);
      expect(result.blue).toBeCloseTo(1, 2);
    });

    it('should handle mixed colors', () => {
      const result = AnnotationSerializer._hexToRgb('#80FF00');
      expect(result.red).toBeCloseTo(0.502, 1);
      expect(result.green).toBeCloseTo(1, 2);
      expect(result.blue).toBeCloseTo(0, 2);
    });

    it('should handle black', () => {
      const result = AnnotationSerializer._hexToRgb('#000000');
      expect(result.red).toBe(0);
      expect(result.green).toBe(0);
      expect(result.blue).toBe(0);
    });

    it('should handle white', () => {
      const result = AnnotationSerializer._hexToRgb('#FFFFFF');
      expect(result.red).toBeCloseTo(1, 2);
      expect(result.green).toBeCloseTo(1, 2);
      expect(result.blue).toBeCloseTo(1, 2);
    });
  });
});
