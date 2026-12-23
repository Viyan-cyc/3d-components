import { arcEvidence, doorSwing, segments } from '../../tools/cad/survey.mjs';
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function recoverDoors(local, bands) {
  const windows = local.filter((r) => r.role === 'window');
  const arcs = windows.filter((r) => ['ARC', 'ELLIPSE'].includes(r.type));
  const lines = segments(local.filter((r) => ['door', 'window'].includes(r.role) && ['LINE', 'LWPOLYLINE', 'POLYLINE'].includes(r.type) && r.points.length === 2), 0.5);
  if (arcs.length * (lines.length + bands.length) > 1500000) {
    return [];
  }
  const near = (p) => bands.some((w) => distance(w.a, p) < 0.16 || distance(w.b, p) < 0.16);
  const recovered = new Set();
  for (const r of arcs) {
    const arc = arcEvidence(r.points);
    if (!arc || !near(arc.center)) {
      continue;
    }
    const s = doorSwing(arc, lines);
    if (!s || !near(s.closed) || Math.abs(Math.abs(s.angle) - Math.PI / 2) > 0.16) {
      continue;
    }
    const width = distance(arc.center, s.closed);
    if (width < 0.6 || width > 1.6) {
      continue;
    }
    recovered.add(r.ref); recovered.add(s.ref);
  }
  for (const r of windows) {
    if (recovered.has(r.ref)) {
      r.role = 'door';
    }
  }
  return [...recovered];
}
export function linkLeaves(items) {
  const possible = new Map();
  for (const a of items) {
    for (const b of items) {
      if (a === b || distance(a.swing.closed, b.swing.closed) > 0.04 || Math.abs(a.swing.angle + b.swing.angle) > 0.12) {
        continue;
      }
      const mid = a.center.map((v, i) => (v + b.center[i]) / 2);
      if (distance(a.center, b.center) < 1 || distance(mid, a.swing.closed) > 0.05) {
        continue;
      }
      if (!possible.has(a)) {
        possible.set(a, []);
      }
      possible.get(a).push(b);
    }
  }
  for (const [a, others] of possible) {
    if (others.length === 1 && possible.get(others[0])?.length === 1) {
      a.record.pairedLeaf = others[0].id;
    }
  }
}
// Evaluate edge-aligned enclosing boxes in the original drawing coordinates.
export function orientedBounds(points) {
  if (points.length < 4 || points.length > 160) {
    return;
  }
  let best;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i]; const [a, b] = points[i - 1]; const length = Math.hypot(x - a, z - b);
    if (length < 0.04) {
      continue;
    }
    const c = (x - a) / length; const s = (z - b) / length;
    const u = points.map(([coordinate, y]) => coordinate * c + y * s); const v = points.map(([coordinate, y]) => y * c - coordinate * s);
    const l = Math.min(...u); const r = Math.max(...u); const t = Math.min(...v); const d = Math.max(...v);
    const area = (r - l) * (d - t);
    if (best && area >= best.area - 1e-8) {
      continue;
    }
    const corners = [[l, t], [r, t], [r, d], [l, d], [l, t]].map(([coordinate, y]) => [coordinate * c - y * s, coordinate * s + y * c]);
    best = { area, corners };
  }
  return best;
}
