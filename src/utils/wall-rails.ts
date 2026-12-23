import type { Vector2 } from 'three';

// Signed distance along a rail consumed by a miter. On each run both
// offset rails must still advance in the direction of the centreline.
export function validWallRails(points: Vector2[], half: number, closed: boolean): boolean {
  const count = points.length;
  if (count < (closed ? 3 : 2)) {
return false;
}
  const cuts: number[] = [];
  for (let i = 0; i < count; i++) {
    if (!closed && (i === 0 || i === count - 1)) {
      cuts.push(0);
      continue;
    }
    const a = points[i].clone().sub(points[(i + count - 1) % count]).normalize();
    const b = points[(i + 1) % count].clone().sub(points[i]).normalize();
    const denominator = 1 + a.dot(b);
    // Miter length exceeds four half-widths, including a full reversal.
    if (denominator < 0.125) {
return false;
}
    cuts.push(half * a.cross(b) / denominator);
  }
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const j = (i + 1) % count;
    if (points[i].distanceTo(points[j]) <= Math.abs(cuts[i] + cuts[j]) + 1e-7) {
return false;
}
  }
  return true;
}
