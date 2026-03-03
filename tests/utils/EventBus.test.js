import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../src/utils/EventBus.js';

describe('EventBus', () => {
  let bus;

  beforeEach(() => {
    bus = new EventBus();
  });

  it('should subscribe and receive events', () => {
    const received = [];
    bus.on('test', (data) => received.push(data));
    bus.emit('test', 'hello');
    bus.emit('test', 'world');
    expect(received).toEqual(['hello', 'world']);
  });

  it('should support multiple listeners on the same event', () => {
    let a = 0, b = 0;
    bus.on('evt', () => a++);
    bus.on('evt', () => b++);
    bus.emit('evt');
    expect(a).toBe(1);
    expect(b).toBe(1);
  });

  it('should unsubscribe with the returned function', () => {
    let count = 0;
    const unsub = bus.on('evt', () => count++);
    bus.emit('evt');
    expect(count).toBe(1);
    unsub();
    bus.emit('evt');
    expect(count).toBe(1);
  });

  it('should unsubscribe with off()', () => {
    let count = 0;
    const handler = () => count++;
    bus.on('evt', handler);
    bus.emit('evt');
    bus.off('evt', handler);
    bus.emit('evt');
    expect(count).toBe(1);
  });

  it('should support once()', () => {
    let count = 0;
    bus.once('evt', () => count++);
    bus.emit('evt');
    bus.emit('evt');
    bus.emit('evt');
    expect(count).toBe(1);
  });

  it('should clear all listeners for an event', () => {
    let count = 0;
    bus.on('evt', () => count++);
    bus.on('evt', () => count++);
    bus.clear('evt');
    bus.emit('evt');
    expect(count).toBe(0);
  });

  it('should clear all listeners', () => {
    let a = 0, b = 0;
    bus.on('a', () => a++);
    bus.on('b', () => b++);
    bus.clear();
    bus.emit('a');
    bus.emit('b');
    expect(a).toBe(0);
    expect(b).toBe(0);
  });

  it('should return correct listener count', () => {
    expect(bus.listenerCount('evt')).toBe(0);
    bus.on('evt', () => {});
    expect(bus.listenerCount('evt')).toBe(1);
    bus.on('evt', () => {});
    expect(bus.listenerCount('evt')).toBe(2);
  });

  it('should not throw when emitting with no listeners', () => {
    expect(() => bus.emit('nonexistent', 'data')).not.toThrow();
  });

  it('should catch errors in handlers without stopping other handlers', () => {
    let called = false;
    bus.on('evt', () => { throw new Error('boom'); });
    bus.on('evt', () => { called = true; });
    bus.emit('evt');
    expect(called).toBe(true);
  });

  it('should pass multiple arguments to handlers', () => {
    let received;
    bus.on('evt', (a, b, c) => { received = [a, b, c]; });
    bus.emit('evt', 1, 'two', [3]);
    expect(received).toEqual([1, 'two', [3]]);
  });
});
