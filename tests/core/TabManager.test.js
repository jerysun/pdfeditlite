import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TabManager } from '../../src/core/TabManager.js';
import { EventBus } from '../../src/utils/EventBus.js';
import { EVENTS } from '../../src/utils/constants.js';

describe('TabManager', () => {
  let bus, tabManager;

  beforeEach(() => {
    bus = new EventBus();
    tabManager = new TabManager(bus);
    // Create a mock tab list element
    const tabListEl = document.createElement('div');
    tabManager.init(tabListEl);
  });

  it('should open a tab and emit TAB_OPENED event', () => {
    const events = [];
    bus.on(EVENTS.TAB_OPENED, (data) => events.push(data));

    const id = tabManager.openTab('test.pdf', new ArrayBuffer(10));

    expect(id).toBeTruthy();
    expect(tabManager.tabCount).toBe(1);
    expect(events.length).toBe(1);
    expect(events[0].fileName).toBe('test.pdf');
  });

  it('should switch tabs and emit TAB_SWITCHED event', () => {
    const events = [];
    bus.on(EVENTS.TAB_SWITCHED, (data) => events.push(data));

    const id1 = tabManager.openTab('a.pdf', new ArrayBuffer(10));
    const id2 = tabManager.openTab('b.pdf', new ArrayBuffer(10));

    // Opening a tab also switches to it, so we should have 2 switch events
    expect(events.length).toBe(2);

    tabManager.switchTab(id1);
    expect(events.length).toBe(3);
    expect(tabManager.activeTabId).toBe(id1);
  });

  it('should close a tab and switch to remaining', () => {
    const id1 = tabManager.openTab('a.pdf', new ArrayBuffer(10));
    const id2 = tabManager.openTab('b.pdf', new ArrayBuffer(10));

    tabManager.closeTab(id2);
    expect(tabManager.tabCount).toBe(1);
    expect(tabManager.activeTabId).toBe(id1);
  });

  it('should emit TAB_CLOSED with lastTab=true when last tab is closed', () => {
    const events = [];
    bus.on(EVENTS.TAB_CLOSED, (data) => events.push(data));

    const id = tabManager.openTab('test.pdf', new ArrayBuffer(10));
    tabManager.closeTab(id);

    expect(events.length).toBe(1);
    expect(events[0].lastTab).toBe(true);
    expect(tabManager.activeTabId).toBeNull();
  });

  it('should track modified state', () => {
    const id = tabManager.openTab('test.pdf', new ArrayBuffer(10));
    expect(tabManager.hasUnsavedChanges()).toBe(false);

    tabManager.setModified(id);
    expect(tabManager.hasUnsavedChanges()).toBe(true);

    tabManager.setSaved(id);
    expect(tabManager.hasUnsavedChanges()).toBe(false);
  });

  it('should save view state', () => {
    const id = tabManager.openTab('test.pdf', new ArrayBuffer(10));
    tabManager.saveViewState(id, { scrollTop: 300, currentPage: 5, scale: 1.5 });

    const tab = tabManager.getActiveTab();
    expect(tab.scrollTop).toBe(300);
    expect(tab.currentPage).toBe(5);
    expect(tab.scale).toBe(1.5);
  });

  it('should get all tabs', () => {
    tabManager.openTab('a.pdf', new ArrayBuffer(10));
    tabManager.openTab('b.pdf', new ArrayBuffer(10));

    const tabs = tabManager.getAllTabs();
    expect(tabs.length).toBe(2);
    expect(tabs[0].fileName).toBe('a.pdf');
    expect(tabs[1].fileName).toBe('b.pdf');
  });

  it('should handle closing non-existent tab gracefully', () => {
    expect(() => tabManager.closeTab('nonexistent')).not.toThrow();
  });

  it('should handle switching to non-existent tab gracefully', () => {
    expect(() => tabManager.switchTab('nonexistent')).not.toThrow();
  });
});
