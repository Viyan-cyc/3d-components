/* eslint-disable no-continue -- Reject non-intersecting samples early in the original numeric loops. */
import type { P, Zone } from '../types';
// Project incident samples onto a circle, then slide to opposite sides.
// Outside the soft band the mapping is exactly the identity.
const radial = (p: P, source: P, zone: Zone) => {
  const [cx, cz] = zone.center;
  const r = zone.radius;
  const dx = p[0] - cx;
  const dz = p[1] - cz;
  const d = Math.hypot(dx, dz);
  if (d >= 1.48 * r) {
    return;
  }
  const ax = cx - source[0];
  const az = cz - source[1];
  const len = Math.hypot(ax, az);
  if (len <= r) {
    return;
  }
  const side = (ax * dz - az * dx) / len;
  const along = (ax * dx + az * dz) / len;
  const t = Math.min(1, Math.max(0, (1.48 - d / r) / 0.48));
  const w = t * t * (3 - 2 * t);
  const h = Math.abs(side);
  const angle = Math.atan2(h + 0.29 * r * w, along);
  const radius = Math.max(d, r + 0.018 * r * w);
  const x = radius * Math.cos(angle);
  const z = (side < 0 ? -1 : 1) * radius * Math.sin(angle);
  p[0] = cx + (ax * x - az * z) / len;
  p[1] = cz + (az * x + ax * z) / len;
};

const distance = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** Group nearby influence bands for joint routing. A contained disc cannot change a silhouette. */
export const routes = (zones: readonly Zone[]) => {
  const ordered = [...zones].sort((a, b) => b.radius - a.radius ||
    a.center[0] - b.center[0] || a.center[1] - b.center[1]);
  const pending = ordered.filter((z, i) => !ordered.slice(0, i)
    .some((o) => distance(z.center, o.center) + z.radius <= o.radius + 1e-10));
  const groups: Zone[][] = [];
  while (pending.length) {
    const group = [pending.pop()];
    for (const z of group) {
      for (let i = pending.length - 1; i >= 0; i--) {
        const o = pending[i];
        if (distance(z.center, o.center) <= 1.48 * (z.radius + o.radius) + 1e-10) {
          group.push(...pending.splice(i, 1));
        }
      }
    }
    groups.push(group);
  }
  return groups;
};
// Transverse envelope of the discs along the particle's incident ray.
// Continue the circular arcs by tangent lines to avoid vertical velocity at contact.
const envelope = (p: P, source: P, group: Zone[]) => {
  const r = distance(p, source);
  if (!r) {
    return;
  }
  const u = (p[0] - source[0]) / r;
  const v = (p[1] - source[1]) / r;

  // Only the connected transverse interval blocking this ray needs a detour.

  // Other intervals limit clearance, so a real channel stays traversable.

  const spans = group
    .map(({ center, radius }) => {
      const x = center[0] - source[0];
      const z = center[1] - source[1];
      const side = z * u - x * v;
      return {
        along: x * u + z * v, side, radius, min: side - radius, max: side + radius,
      };
    })
    .filter((s) => s.along > 0)
    .sort((a, b) => a.min - b.min);
  let lo = 0;
  let hi = 0;
  for (let i = spans.length - 1; i >= 0; i--) {
    const a = spans[i];
    if (a.min <= hi && a.max >= lo) {
      lo = Math.min(lo, a.min);
      hi = Math.max(hi, a.max);
    }
  }
  for (const a of spans) {
    if (a.min <= hi && a.max >= lo) {
      lo = Math.min(lo, a.min);
      hi = Math.max(hi, a.max);
    }
  }
  if (lo >= 0 || hi <= 0) {
    return;
  }
  let clearanceAbove = Infinity;
  let clearanceBelow = Infinity;
  for (const a of spans) {
    if (a.min > hi) {
      clearanceAbove = Math.min(clearanceAbove, a.min - hi);
    }
    if (a.max < lo) {
      clearanceBelow = Math.min(clearanceBelow, lo - a.max);
    }
  }
  const sign = hi + lo <= 1e-10 ? 1 : -1;
  const clearance = sign === 1 ? clearanceAbove : clearanceBelow;
  let offset = 0;
  for (const a of spans) {
    if (a.min > hi || a.max < lo) {
      continue;
    }
    const radius = a.radius + Math.min(0.018 * a.radius, clearance * 0.35);
    const t = Math.abs(r - a.along);
    const k = radius * 0.8;
    const width = t < k ? Math.sqrt(radius * radius - t * t) : radius * 0.6 - ((t - k) * 4) / 3;
    offset = Math.max(offset, sign * a.side + width);
  }
  p[0] -= v * offset * sign;
  p[1] += u * offset * sign;
};

/** Preserve the original one-disc deformation away from neighbouring groups. */
export const displace = (p: P, source: P, groups: Zone[][]) => {
  if (!groups.length) {
    return;
  }
  if (groups.length === 1 && groups[0].length === 1) {
    radial(p, source, groups[0][0]);
    return;
  }
  for (const group of groups) {
    if (group.length === 1) {
      radial(p, source, group[0]);
    } else {
      envelope(p, source, group);
    }
  }
};
