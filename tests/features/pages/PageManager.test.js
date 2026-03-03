import { describe, it, expect } from 'vitest';
import { PageManager } from '../../../src/features/pages/PageManager.js';
import { EventBus } from '../../../src/utils/EventBus.js';

describe('PageManager', () => {
  describe('parsePageRange', () => {
    it('should parse single pages', () => {
      expect(PageManager.parsePageRange('3', 10)).toEqual([3]);
    });

    it('should parse page ranges', () => {
      expect(PageManager.parsePageRange('1-3', 10)).toEqual([1, 2, 3]);
    });

    it('should parse mixed ranges and singles', () => {
      expect(PageManager.parsePageRange('1-3, 5, 7-10', 10)).toEqual([1, 2, 3, 5, 7, 8, 9, 10]);
    });

    it('should deduplicate pages', () => {
      expect(PageManager.parsePageRange('1-3, 2-4', 10)).toEqual([1, 2, 3, 4]);
    });

    it('should sort pages', () => {
      expect(PageManager.parsePageRange('5, 2, 8, 1', 10)).toEqual([1, 2, 5, 8]);
    });

    it('should clamp to total pages', () => {
      expect(PageManager.parsePageRange('1-20', 5)).toEqual([1, 2, 3, 4, 5]);
    });

    it('should ignore page 0 and negatives', () => {
      expect(PageManager.parsePageRange('0, -1, 1', 10)).toEqual([1]);
    });

    it('should handle empty string', () => {
      expect(PageManager.parsePageRange('', 10)).toEqual([]);
    });

    it('should handle whitespace', () => {
      expect(PageManager.parsePageRange('  1 - 3 ,  5 ', 10)).toEqual([1, 2, 3, 5]);
    });

    it('should handle single page range', () => {
      expect(PageManager.parsePageRange('5-5', 10)).toEqual([5]);
    });

    it('should ignore invalid entries', () => {
      expect(PageManager.parsePageRange('abc, 2, xyz', 10)).toEqual([2]);
    });
  });
});

describe('PageManager operations', () => {
  let pageManager;

  it('should construct without error', () => {
    const bus = new EventBus();
    pageManager = new PageManager(bus);
    expect(pageManager).toBeTruthy();
  });
});
