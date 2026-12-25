import { describe, expect, it, vi } from 'vitest';
import { createDomainEventBus, createEventBus } from '../src/shared/eventBus';

interface TestEvents {
  PING: { readonly value: number };
  LABEL: { readonly text: string };
}

describe('EventBus', () => {
  it('delivers typed payloads in registration order and supports unsubscribe', () => {
    const bus = createEventBus<TestEvents>();
    const order: string[] = [];

    const offFirst = bus.on('PING', ({ value }) => order.push(`first:${value}`));
    bus.on('PING', ({ value }) => order.push(`second:${value}`));

    bus.emit('PING', { value: 7 });
    expect(order).toEqual(['first:7', 'second:7']);
    expect(bus.listenerCount('PING')).toBe(2);

    offFirst();
    expect(bus.listenerCount('PING')).toBe(1);

    bus.emit('PING', { value: 8 });
    expect(order).toEqual(['first:7', 'second:7', 'second:8']);
  });

  it('invokes once() handlers exactly once without skipping subsequent listeners', () => {
    const bus = createEventBus<TestEvents>();
    const calls: string[] = [];

    bus.once('LABEL', ({ text }) => calls.push(`once:${text}`));
    bus.on('LABEL', ({ text }) => calls.push(`always:${text}`));

    bus.emit('LABEL', { text: 'A' });
    bus.emit('LABEL', { text: 'B' });

    expect(calls).toEqual(['once:A', 'always:A', 'always:B']);
    expect(bus.listenerCount('LABEL')).toBe(1);
  });

  it('supports off(), clear(event), and clear()', () => {
    const bus = createEventBus<TestEvents>();
    const pingSpy = vi.fn();
    const labelSpy = vi.fn();

    bus.on('PING', pingSpy);
    bus.on('LABEL', labelSpy);

    bus.off('PING', pingSpy);
    bus.emit('PING', { value: 1 });
    expect(pingSpy).not.toHaveBeenCalled();
    expect(bus.listenerCount('PING')).toBe(0);

    bus.clear('LABEL');
    bus.emit('LABEL', { text: 'x' });
    expect(labelSpy).not.toHaveBeenCalled();

    bus.on('PING', pingSpy);
    bus.on('LABEL', labelSpy);
    bus.clear();
    expect(bus.listenerCount('PING')).toBe(0);
    expect(bus.listenerCount('LABEL')).toBe(0);
  });

  it('supports typed DomainEventMap via createDomainEventBus', () => {
    const bus = createDomainEventBus();
    const received: number[] = [];

    bus.on('LINES_CLEARED', (payload) => {
      received.push(payload.linesCleared);
    });

    bus.emit('LINES_CLEARED', {
      rows: [0],
      cols: [3],
      clearedCells: [],
      linesCleared: 2,
      clearedCoreCount: 1,
      clearedGoldCount: 0,
      isAllClear: false,
    });

    expect(received).toEqual([2]);
  });
});
