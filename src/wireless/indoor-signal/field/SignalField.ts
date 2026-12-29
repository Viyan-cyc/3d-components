/* eslint-disable no-continue -- Reject non-intersecting samples early in the original numeric loops. */
import type {
  P, SignalData, FieldOptions, HeightBounds,
} from '../types';
import { inside } from './geometry';

/** The nominal horizontal slice includes both boundaries. */
export const intersectsHeight = ({ minY, maxY }: HeightBounds, y: number) =>
  (minY === undefined || y >= minY) && (maxY === undefined || y <= maxY);
const valid = (p: P) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const freeze = <T>(x: T): T => {
  if (x && typeof x === 'object') {
    for (const v of Object.values(x)) {
      freeze(v);
    }
    Object.freeze(x);
  }
  return x;
};
const checked = (input: SignalData, opts: FieldOptions) => {
  const data = structuredClone(input);
  const {
    rooms, walls, zones, source,
  } = data;
  if (
    !Number.isFinite(opts.range) ||
    opts.range <= 0 ||
    !Number.isFinite(opts.loss) ||
    opts.loss < 0 ||
    opts.loss > 1 ||
    !valid(source) ||
    rooms.some((r) => r.length < 3 || !r.every(valid)) ||
    !rooms.some((r) => inside(...source, r))
  ) {
    throw new RangeError('Invalid floor or source');
  }
  for (const { minY, maxY } of [...walls, ...zones]) {
    if (
      (minY !== undefined && !Number.isFinite(minY)) ||
      (maxY !== undefined && !Number.isFinite(maxY)) ||
      (minY !== undefined && maxY !== undefined && minY > maxY)
    ) {
      throw new RangeError('Invalid obstacle height');
    }
  }
  for (const { a, b, gaps } of walls) {
    if (!valid(a) || !valid(b)) {
      throw new RangeError('Invalid wall');
    }
    const len = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (!len || gaps.some((g) => !valid(g) || g[0] < 0 || g[0] > g[1] || g[1] > len + 1e-6)) {
      throw new RangeError('Invalid wall opening');
    }
  }
  for (const { center, radius } of zones) {
    if (
      !valid(center) ||
      !Number.isFinite(radius) ||
      radius <= 0 ||
      Math.hypot(center[0] - source[0], center[1] - source[1]) <= radius
    ) {
      throw new RangeError('Invalid avoidance zone or source inside obstacle');
    }
  }
  return freeze({ data, opts: { ...opts } });
};

/** Host-owned, single source strength model. Distances and wall gap offsets in metres. */
export class SignalField {
  private state: ReturnType<typeof checked>;
  private listeners = new Set<() => void>();
  private version = 0;
  private dead = false;
  constructor(data: SignalData, options: Partial<FieldOptions> = {}) {
    this.state = checked(data, { range: 9.6, loss: 0.51, ...options });
  }

  get revision() {
    return this.version;
  }

  get rooms() {
    return this.state.data.rooms;
  }

  get source() {
    return this.state.data.source;
  }

  get walls() {
    return this.state.data.walls;
  }

  get zones() {
    return this.state.data.zones;
  }

  get range() {
    return this.state.opts.range;
  }

  get loss() {
    return this.state.opts.loss;
  }

  private commit(data: SignalData, options: FieldOptions) {
    if (this.dead) {
      throw Error('Disposed field');
    }
    this.state = checked(data, options);
    this.version++;
    for (const fn of this.listeners) {
      fn();
    }
  }

  /** Validate a complete replacement before publishing its revision. */
  setData(data: SignalData) {
    this.commit(data, this.state.opts);
  }

  setSource(source: P) {
    this.setData({ ...this.state.data, source });
  }

  setOptions(patch: Partial<FieldOptions>) {
    this.commit(this.state.data, { ...this.state.opts, ...patch });
  }

  subscribe(fn: () => void) {
    if (this.dead) {
      throw Error('Disposed field');
    }
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  dispose() {
    this.dead = true;
    this.listeners.clear();
  }

  contains(x: number, z: number) {
    return this.rooms.some((r) => inside(x, z, r));
  }

  /** Normalized raw strength, before palette and trajectory effects. */
  sample(x: number, z: number, y: number = 1) {
    if (!Number.isFinite(y)) {
      throw new RangeError('Invalid sample height');
    }
    const [sx, sz] = this.source;
    const u = x - sx;
    const v = z - sz;
    let s = Math.max(0, 1 - Math.hypot(u, v) / this.range) ** 0.85;
    const seen: number[] = [];
    for (const wall of this.walls) {
      if (!intersectsHeight(wall, y)) {
        continue;
      }
      const { a, b, gaps } = wall;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const det = u * dz - v * dx;
      if (Math.abs(det) < 1e-8) {
        continue;
      }
      const t = ((a[0] - sx) * dz - (a[1] - sz) * dx) / det;
      if (t <= 0 || t >= 1) {
        continue;
      }
      const f = ((a[0] - sx) * v - (a[1] - sz) * u) / det;
      if (f < 0 || f > 1) {
        continue;
      }
      const d = f * Math.hypot(dx, dz);
      if (gaps.some(([l, h]) => d >= l && d <= h) || seen.some((h) => Math.abs(h - t) < 1e-6)) {
        continue;
      }
      seen.push(t);
      s *= 1 - this.loss;
    }
    return s;
  }
}
