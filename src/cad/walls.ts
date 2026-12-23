import type { Shape } from './normalize';
import type { XY } from './contracts';

export type Segment = { a: XY; b: XY; refs: Shape[] };
export type Run = Segment & { width: number; id: string };
export const eps = 0.001;
export const sub = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];
export const len = (a: XY, b: XY) => Math.hypot(...sub(a, b));
export const plus = (a: XY, b: XY, t = 1): XY => [a[0] + t * b[0], a[1] + t * b[1]];
export const axis = (w: Segment): XY => sub(w.b, w.a).map((x) => x / len(w.a, w.b)) as XY;
export const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0];
export const ref = (s: Shape) => [...s.instances, s.handle].map(encodeURIComponent).join('/');
export function block(code: string, refs: Shape[], reason: string): never {
  throw Object.assign(new Error(reason), { code, refs: refs.map(ref) });
}
export function segments(shapes: Shape[]) {
  const result: Segment[] = [];
  for (const shape of shapes) {
    if (!['LINE', 'LWPOLYLINE', 'POLYLINE'].includes(shape.type) || shape.points.length < 2) {
      block('UNSUPPORTED_STRUCTURE', [shape], '结构须由直线段表示');
    }
    for (let i = 1; i < shape.points.length; i++) {
      const [a, b] = shape.points.slice(i - 1, i + 1);
      if (len(a, b) <= eps) {
        block('SHORT_SEGMENT', [shape], '线段过短');
      }
      if (result.length >= 1000) {
        block('LIMIT_EXCEEDED', [shape], '单层单类结构超过 1000 段');
      }
      const old = result.find((s) => (len(s.a, a) <= eps && len(s.b, b) <= eps) || (len(s.a, b) <= eps && len(s.b, a) <= eps));
      if (old) {
        old.refs.push(shape);
      } else {
        result.push({ a, b, refs: [shape] });
      }
    }
  }
  return result;
}
const within = (s: Segment, p: XY, tol: number) =>
  dot(sub(p, s.a), axis(s)) >= -tol && dot(sub(p, s.b), axis(s)) <= tol;
export function intersection(s: Segment, t: Segment, tol = eps) {
  const u = axis(s);
  const v = axis(t);
  const det = cross(u, v);
  if (Math.abs(det) < 1e-8) {
    return null;
  }
  const p = plus(s.a, u, cross(sub(t.a, s.a), v) / det);
  return within(s, p, tol) && within(t, p, tol) ? p : null;
}
export function walls(centres: Shape[], edges: Shape[], width: number, level: string) {
  const lines = segments(centres).map((s) => ({ ...s, width }));
  const sides = segments(edges);
  while (sides.length) {
    const s = sides[0];
    sides.shift();
    const u = axis(s);
    const candidates = sides.filter((t) => {
      const d = Math.abs(cross(sub(t.a, s.a), u));
      return (
        Math.abs(cross(u, axis(t))) < 1e-6 &&
        d >= 0.06 &&
        d <= 0.6 &&
        Math.min(Math.abs(dot(u, sub(t.a, s.a))), Math.abs(dot(u, sub(t.b, s.a)))) <= eps &&
        Math.abs(len(s.a, s.b) - len(t.a, t.b)) <= eps
      );
    });
    if (candidates.length !== 1) {
      block('AMBIGUOUS_WALL', s.refs, '平行墙边无法唯一配对');
    }
    const t = candidates[0];
    const delta = cross(u, sub(t.a, s.a));
    sides.splice(sides.indexOf(t), 1);
    const n: XY = [-u[1], u[0]];
    lines.push({
      a: plus(s.a, n, delta / 2),
      b: plus(s.b, n, delta / 2),
      width: Math.abs(delta),
      refs: [...s.refs, ...t.refs],
    });
  }
  if (!lines.length) {
    block('MISSING_WALL', [], '缺少墙体');
  }
  const runs: Run[] = lines.map((w) => {
    const source = w.refs[0];
    const first = source.points.findIndex((p) => len(p, w.a) <= eps);
    const suffix = source.points.length > 2 ? `-${ first}` : '';
    return { ...w, id: `${level }-wall-${ ref(source) }${suffix}` };
  });
  const joints: XY[] = [];
  for (const [i, s] of runs.entries()) {
    for (const t of runs.slice(i + 1)) {
      const p = intersection(s, t, 0.01);
      if (p) {
        for (const w of [s, t]) {
          if (len(w.a, p) <= 0.01) {
            w.a = p;
          }
          if (len(w.b, p) <= 0.01) {
            w.b = p;
          }
          if (len(w.a, w.b) <= eps) {
            block('AMBIGUOUS_WALL', w.refs, '墙角吸附后墙段退化');
          }
        }
        joints.push(p);
      } else if (
        Math.abs(cross(axis(s), axis(t))) < 1e-6 &&
        Math.abs(cross(axis(s), sub(t.a, s.a))) < (s.width + t.width) / 2 - eps
      ) {
        const [a, b] = [t.a, t.b].map((q) => dot(sub(q, s.a), axis(s))).sort((x, y) => x - y);
        if (Math.min(b, len(s.a, s.b)) - Math.max(0, a) > eps) {
          block('AMBIGUOUS_WALL', [...s.refs, ...t.refs], '平行墙重叠');
        }
      }
    }
  }
  return { runs, joints };
}
