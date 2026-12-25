import { describe, expect, it } from 'vitest';
import { createRng, normalizeSeed } from '../src/core/rng';

describe('normalizeSeed', () => {
  it('normalizes numbers, negative values, floats, NaN, and strings into uint32', () => {
    expect(normalizeSeed(42)).toBe(42);
    expect(normalizeSeed(0)).toBe(0);
    expect(normalizeSeed(-1)).toBe(0xffffffff);
    expect(normalizeSeed(12.9)).toBe(12);
    expect(normalizeSeed(Number.NaN)).toBe(0);
    expect(normalizeSeed(Number.POSITIVE_INFINITY)).toBe(0);
    expect(normalizeSeed('BLOCKTRO')).toBe(normalizeSeed('BLOCKTRO'));
    expect(normalizeSeed('BLOCKTRO')).not.toBe(normalizeSeed('blocktro'));
    expect(normalizeSeed('')).toBeGreaterThanOrEqual(0);
  });
});

describe('Rng (Mulberry32)', () => {
  it('produces identical sequences for the same numeric or string seed', () => {
    const a = createRng(1337);
    const b = createRng(1337);
    const s1 = createRng('CRT-BALATRO-2026');
    const s2 = createRng('CRT-BALATRO-2026');

    for (let i = 0; i < 1000; i += 1) {
      expect(a.next()).toBe(b.next());
      expect(s1.next()).toBe(s2.next());
    }
  });

  it('produces uniform values strictly inside [0, 1) even for edge seeds', () => {
    for (const seed of [0, -1, 0xffffffff, Number.NaN, '', '🎮']) {
      const rng = createRng(seed);
      const seen = new Set<number>();
      for (let i = 0; i < 100; i += 1) {
        const value = rng.next();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
        seen.add(value);
      }
      expect(seen.size).toBeGreaterThan(90);
    }
  });

  it('saves, restores, and clones internal state identically', () => {
    const rng = createRng('replay-seed');
    for (let i = 0; i < 25; i += 1) rng.next();

    const savedState = rng.getState();
    const cloned = rng.clone();
    const expected = Array.from({ length: 20 }, () => rng.next());

    expect(Array.from({ length: 20 }, () => cloned.next())).toEqual(expected);

    rng.setState(savedState);
    expect(Array.from({ length: 20 }, () => rng.next())).toEqual(expected);
  });

  it('respects inclusive bounds in nextInt and rejects invalid ranges', () => {
    const rng = createRng(99);
    expect(rng.nextInt(5, 5)).toBe(5);

    const hits = new Set<number>();
    for (let i = 0; i < 200; i += 1) {
      const n = rng.nextInt(-2, 3);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(-2);
      expect(n).toBeLessThanOrEqual(3);
      hits.add(n);
    }
    expect(hits.size).toBe(6);

    expect(() => rng.nextInt(5, 4)).toThrow(RangeError);
    expect(() => rng.nextInt(1.5, 4)).toThrow(RangeError);
  });

  it('supports pick, pickWeighted, and non-mutating shuffle', () => {
    const rng = createRng(2026);
    const items = ['a', 'b', 'c', 'd', 'e'];
    const shuffled = rng.shuffle(items);

    expect(items).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect([...shuffled].sort()).toEqual(items);

    const weighted = [
      { id: 'zero', w: 0 },
      { id: 'heavy', w: 9 },
      { id: 'light', w: 1 },
    ];
    let heavyCount = 0;
    for (let i = 0; i < 500; i += 1) {
      const picked = rng.pickWeighted(weighted, (item) => item.w);
      expect(picked.id).not.toBe('zero');
      if (picked.id === 'heavy') heavyCount += 1;
    }
    expect(heavyCount).toBeGreaterThan(400);

    expect(() => rng.pick([])).toThrow(RangeError);
    expect(() => rng.pickWeighted([{ w: 0 }], (x) => x.w)).toThrow(RangeError);
    expect(() => rng.pickWeighted([{ w: -1 }], (x) => x.w)).toThrow(RangeError);
  });
});
