const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const UINT32_MODULO = 4294967296;

export function normalizeSeed(seed: number | string): number {
  if (typeof seed === 'string') {
    let hash = FNV_OFFSET_BASIS;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, FNV_PRIME);
    }
    return hash >>> 0;
  }

  if (!Number.isFinite(seed)) {
    return 0;
  }

  return Math.trunc(seed) >>> 0;
}

/**
 * Deterministic 32-bit Mulberry32 PRNG.
 * Pure TypeScript with serializable state for 100% seed-based replay.
 */
export class Rng {
  readonly initialSeed: number;
  private state: number;

  constructor(seed: number | string) {
    this.initialSeed = normalizeSeed(seed);
    this.state = this.initialSeed;
  }

  getState(): number {
    return this.state;
  }

  setState(state: number): void {
    this.state = normalizeSeed(state);
  }

  clone(): Rng {
    const copy = new Rng(this.initialSeed);
    copy.state = this.state;
    return copy;
  }

  /** Returns a uniform float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_MODULO;
  }

  /** Returns a uniform integer in [min, max] (inclusive). */
  nextInt(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
      throw new RangeError(`Invalid integer range: [${min}, ${max}]`);
    }

    const span = max - min + 1;
    return min + Math.floor(this.next() * span);
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RangeError('Cannot pick from an empty array');
    }

    const index = this.nextInt(0, items.length - 1);
    return items[index] as T;
  }

  pickWeighted<T>(items: readonly T[], getWeight: (item: T) => number): T {
    if (items.length === 0) {
      throw new RangeError('Cannot pickWeighted from an empty array');
    }

    let totalWeight = 0;
    let lastPositiveIndex = -1;

    for (let i = 0; i < items.length; i += 1) {
      const weight = getWeight(items[i] as T);
      if (!Number.isFinite(weight) || weight < 0) {
        throw new RangeError(`Invalid weight at index ${i}: ${weight}`);
      }
      if (weight > 0) {
        totalWeight += weight;
        lastPositiveIndex = i;
      }
    }

    if (totalWeight <= 0 || lastPositiveIndex === -1) {
      throw new RangeError('Total weight must be greater than 0');
    }

    let roll = this.next() * totalWeight;
    for (let i = 0; i < items.length; i += 1) {
      const weight = getWeight(items[i] as T);
      if (weight <= 0) {
        continue;
      }
      roll -= weight;
      if (roll < 0) {
        return items[i] as T;
      }
    }

    return items[lastPositiveIndex] as T;
  }

  shuffle<T>(items: readonly T[]): T[] {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = this.nextInt(0, i);
      const tmp = result[i] as T;
      result[i] = result[j] as T;
      result[j] = tmp;
    }
    return result;
  }
}

export function createRng(seed: number | string): Rng {
  return new Rng(seed);
}
