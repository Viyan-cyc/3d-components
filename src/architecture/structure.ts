import { Vector2 } from 'three';
import { computeCorner } from '../utils/filletUtils';
import type {
  StraightWall, BuildingDocument, Slab, Stair,
} from './types';

export const straightRun = (wall: StraightWall, i: number) => {
  const pts = wall.path.map(([x, , z]) => new Vector2(x, z));
  const n = pts.length;
  if (!Number.isInteger(i) || i < 0 || i >= n - (wall.close ? 0 : 1)) {
    return null;
  }
  const corner = (k: number) =>
    !wall.close && (k === 0 || k === n - 1)
      ? null
      : computeCorner(
        pts[(k + n - 1) % n],
        pts[k],
        pts[(k + 1) % n],
        wall.radius ?? 0,
      );
  const j = (i + 1) % n;
  const a = corner(i)?.t2 ?? pts[i];
  const b = corner(j)?.t1 ?? pts[j];
  return { a, b, length: a.distanceTo(b) };
};

export const wellValid = (s: Slab) => {
  const q = s.well;
  if (q === undefined) {
    return true;
  }
  return (
    Boolean(q) &&
    [q.x, q.z, q.width, q.depth].every(Number.isFinite) &&
    q.width > 0 &&
    q.depth > 0 &&
    Math.abs(q.x) + q.width / 2 <= s.width / 2 + 1e-7 &&
    Math.abs(q.z) + q.depth / 2 <= s.depth / 2 + 1e-7 &&
    q.width * q.depth < s.width * s.depth
  );
};

// v1 stair runs along local +X. A rectangular void may meet a floor edge.
export const stairValid = (doc: BuildingDocument, s: Stair) => {
  const slab = doc.elements.find((p): p is Slab => p.id === s.slabId && p.kind === 'slab');
  const from = doc.levels.find((l) => l.id === s.levelId);
  const to = doc.levels.find((l) => l.id === s.toLevelId);
  if (
    !slab?.well ||
    !from ||
    !to ||
    to.id !== slab.levelId ||
    Math.abs(to.elevation - from.elevation - s.height) > 0.0001 ||
    s.position[1] !== 0 ||
    slab.position[1] !== 0
  ) {
    return false;
  }
  const q = slab.well;
  const c = Math.cos(s.rotation[1]);
  const sn = Math.sin(s.rotation[1]);
  const u = Math.cos(slab.rotation[1]);
  const v = Math.sin(slab.rotation[1]);
  return [0, s.run].every((t) =>
    [-s.width / 2, s.width / 2].every((d) => {
      const x = s.position[0] + t * c + d * sn - slab.position[0];
      const z = s.position[2] - t * sn + d * c - slab.position[2];
      return (
        Math.abs(u * x - v * z - q.x) <= q.width / 2 + 0.0001 &&
        Math.abs(v * x + u * z - q.z) <= q.depth / 2 + 0.0001
      );
    }));
};

/** Local strips clipped around the well. Adjacent fragments share the same seam. */
export function floorStrips(
  slab: Slab,
  pitch: number,
  gap: number,
): Array<{ x: number; z: number; width: number; depth: number }> {
  const { width, depth, well: q } = slab;
  if (!(pitch > gap && gap >= 0)) {
    throw new RangeError('Invalid board spacing');
  }
  const rows = Math.max(1, Math.min(256, Math.round(depth / pitch)));
  const step = depth / rows;
  const strips: Array<{ x: number; z: number; width: number; depth: number }> =
    [];
  function add(left: number, right: number, start: number, end: number) {
    if (right - left > 1e-6 && end - start > 1e-6) {
      strips.push({
        x: (left + right) / 2,
        z: (start + end) / 2,
        width: right - left,
        depth: end - start,
      });
    }
  }
  for (let i = 0; i < rows; i++) {
    const start = i * step - depth / 2 + (i ? gap / 2 : 0);
    const end = (i + 1) * step - depth / 2 - (i + 1 === rows ? 0 : gap / 2);
    const a = -width / 2;
    const b = width / 2;
    if (!q) {
      add(a, b, start, end);
      continue;
    }
    const low = Math.max(start, q.z - q.depth / 2);
    const high = Math.min(end, q.z + q.depth / 2);
    if (low >= high) {
      add(a, b, start, end);
      continue;
    }
    add(a, b, start, low);
    add(a, b, high, end);
    add(a, q.x - q.width / 2, low, high);
    add(q.x + q.width / 2, b, low, high);
  }
  return strips;
}
