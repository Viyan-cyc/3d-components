import type { WallData, WallHole } from '../core/Wall';
export type XY = [number, number];
export type Opening = {
  type: string;
  from: number;
  to: number;
  hinge?: string;
  side?: number;
  sliding?: boolean;
  style?: 'slideWindow' | 'floorWindow';
  sill?: number;
  head?: number;
};
export type Line = {
  id: string;
  a: XY;
  b: XY;
  t: number;
  openings?: Opening[];
};
export interface PlanData {
  walls: Line[];
  rooms: { name: string; at: XY; outline?: XY[] }[];
  furniture: Item[];
  height: number;
  rails?: XY[][];
  surfaces?: { mat: 'grass' | 'paving' | 'deck'; outline: XY[] }[];
  guardWalls?: string[];
  outline?: XY[];
}
export type Item = {
  model: string;
  at: XY;
  size: XY;
  fixtures?: XY[];
  rot?: number;
  source?: string;
};
type Edge = {
  a: XY;
  b: XY;
  t: number;
  ids: string[];
  cuts: { a: XY; b: XY; o: Opening }[];
};
const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (a: XY, b: XY): XY => [
  (b[0] - a[0]) / dist(a, b),
  (b[1] - a[1]) / dist(a, b),
];
const move = (a: XY, v: XY, d: number): XY => [
  a[0] + d * v[0],
  a[1] + d * v[1],
];
const cross = (u: XY, v: XY) => u[0] * v[1] - u[1] * v[0];
const dot = (u: XY, v: XY) => u[0] * v[0] + u[1] * v[1];
const reverse = (e: Edge): Edge => ({ ...e, a: e.b, b: e.a });
// HouseSpec uses absolute axis coordinates for orthogonal openings.
export const points = (w: Line, o: Opening): [XY, XY] => {
  const axis = Math.abs(w.b[0] - w.a[0]) >= Math.abs(w.b[1] - w.a[1]) ? 0 : 1;
  const v = unit(w.a, w.b);
  const at = (x: number) => move(w.a, v, (x - w.a[axis]) / v[axis]);
  return [at(o.from), at(o.to)];
};
const splitEdges = (plan: PlanData) => {
  const nodes: XY[] = [];
  const snap = (p: XY) => {
    const found = nodes.find((n) => dist(n, p) <= 8);
    if (found) {
      return found;
    }
    nodes.push(p);
    return p;
  };
  const lines = plan.walls.map((w) => ({ ...w, a: snap(w.a), b: snap(w.b) }));
  const edges: Edge[] = [];
  for (const w of lines) {
    const len = dist(w.a, w.b);
    if (!(len > 0 && w.t > 0)) {
      throw Error(`Invalid wall ${w.id}`);
    }
    const u = unit(w.a, w.b);
    const cuts = (w.openings || []).map((o) => {
      const [a, b] = points(w, o);
      return { a, b, o };
    });
    let start = 0;
    let end = len;
    const gaps: [number, number][] = [];
    lines.forEach((v) => {
      if (v === w) {
        return;
      }
      const n = unit(v.a, v.b);
      const det = cross(u, n);
      if (Math.abs(det) < 0.01) {
        return;
      }
      const delta: XY = [v.a[0] - w.a[0], v.a[1] - w.a[1]];
      const x = cross(delta, n) / det;
      const y = cross(delta, u) / det;
      const vl = dist(v.a, v.b);
      const pad = v.t / (2 * Math.abs(det));
      if (y <= 8 || y >= vl - 8 || x < -pad || x > len + pad) {
        return;
      }
      if (x <= pad + 8) {
        start = Math.max(start, x + pad);
      } else if (x >= len - pad - 8) {
        end = Math.min(end, x - pad);
      } else if (
        Math.abs(u[0]) < Math.abs(n[0]) ||
        (Math.abs(u[0]) === Math.abs(n[0]) && w.id > v.id)
      ) {
        gaps.push([x - pad, x + pad]);
      }
    });
    for (const [left, right] of [
      ...gaps.sort((a, b) => a[0] - b[0]),
      [end, end],
    ]) {
      const limit = Math.min(end, left);
      if (limit > start + 1) {
        edges.push({
          a: start === 0 ? w.a : move(w.a, u, start),
          b: limit === len ? w.b : move(w.a, u, limit),
          ids: [w.id],
          t: w.t,
          cuts: cuts.filter((c) => {
            const x = (dist(w.a, c.a) + dist(w.a, c.b)) / 2;
            return x >= start && x <= limit;
          }),
        });
      }
      start = Math.max(start, right);
    }
  }
  return edges;
};
export const prepareWallPaths = (
  plan: PlanData,
  height = plan.height / 1000,
) => {
  const edges = splitEdges(plan);
  const incident = new Map<XY, Edge[]>();
  for (const e of edges) {
    for (const p of [e.a, e.b]) {
      incident.set(p, [...(incident.get(p) || []), e]);
    }
  }
  const remaining = new Set(edges);
  const result: { data: WallData; ids: string[] }[] = [];
  while (remaining.size) {
    const first = remaining.values().next().value;
    remaining.delete(first);
    let chain = [first];
    for (let side = 0; side < 2; side++) {
      while (true) {
        const last = chain[chain.length - 1];
        const at = last.b;
        if (at === chain[0].a) {
          break;
        }
        const u = unit(last.a, at);
        const next = (incident.get(at) || []).filter((e) => remaining.has(e) && e.t === last.t);
        const dir = (e: Edge) => unit(at, e.a === at ? e.b : e.a);
        const e = next.sort((a, b) => dot(u, dir(b)) - dot(u, dir(a)))[0];
        if (
          !e ||
          ((incident.get(at)?.length || 0) > 2 && dot(u, dir(e)) < 0.999)
        ) {
          break;
        }
        remaining.delete(e);
        const seg = e.a === at ? e : reverse(e);
        if (dot(u, dir(e)) > 0.999999) {
          chain[chain.length - 1] = {
            ...last,
            b: seg.b,
            ids: last.ids.concat(seg.ids),
            cuts: last.cuts.concat(seg.cuts),
          };
        } else {
          chain.push(seg);
        }
      }
      chain = chain.reverse().map(reverse);
    }
    const path = chain.map((e) => e.a);
    const tail = chain[chain.length - 1].b;
    const close = tail === path[0];
    if (!close) {
      path.push(tail);
    }
    const hole: WallHole[] = [];
    chain.forEach((e, segment) => {
      for (const { a, b, o } of e.cuts) {
        const l = dist(e.a, e.b) / 1000;
        const along = (p: XY) =>
          dot([p[0] - e.a[0], p[1] - e.a[1]], unit(e.a, e.b)) / 1000;
        const x = Math.max(0.001, Math.min(along(a), along(b)));
        const y = Math.min(l - 0.001, Math.max(along(a), along(b)));
        const low = o.type === 'window' ? (o.sill ?? 780) / 1000 : -0.01;
        const high = Math.min(height + 0.01, (o.head ?? 2150) / 1000);
        if (y > x && high > low) {
          hole.push({
            segment,
            path: [
              [x, low],
              [y, low],
              [y, high],
              [x, high],
            ],
          });
        }
      }
    });
    result.push({
      data: {
        miter: true,
        path: path.map(([x, z]) => [x / 1000, 0, z / 1000]),
        height,
        width: first.t / 1000,
        close,
        hole,
      },
      ids: chain.flatMap((e) => e.ids),
    });
  }
  return result;
};
