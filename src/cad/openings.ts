import type { Opening } from '../architecture/types';
import type { Shape } from './normalize';
import type { Run } from './walls';
import {
  axis, block, cross, dot, eps, len, ref, segments, sub,
} from './walls.ts';

export function openings(
  shapes: Shape[],
  kind: 'door' | 'window',
  runs: Run[],
  levelId: string,
  height: number,
  sill: number,
) {
  return segments(shapes).map((s) => {
    const matches = runs.filter((w) =>
      [s.a, s.b].every((p) => {
        const d = sub(p, w.a);
        const u = axis(w);
        const t = dot(d, u);
        return Math.abs(cross(u, d)) <= eps && t > eps && t < len(w.a, w.b) - eps;
      }));
    if (matches.length !== 1) {
      block('UNMATCHED_OPENING', s.refs, '洞口必须完整归属同一墙段');
    }
    const wall = matches[0];
    const u = axis(wall);
    const [offset, end] = [s.a, s.b].map((p) => dot(sub(p, wall.a), u)).sort((a, b) => a - b);
    for (const other of runs) {
      if (other === wall) {
        continue;
      }
      const normal: [number, number] = [-u[1], u[0]];
      const half = other.width / 2;
      const v = axis(other);
      // Separating axes of the clear aperture and the neighbouring solid wall.
      const clearance = [u, normal, v, [-v[1], v[0]] as [number, number]].some((n) => {
        const r = Math.abs(cross(n, v)) * half;
        const t = (Math.abs(cross(n, u)) * wall.width) / 2;
        const a = dot(n, other.a);
        const b = dot(n, other.b);
        const c = dot(n, s.a);
        const d = dot(n, s.b);
        return (
          Math.max(a, b) + r <= Math.min(c, d) - t + eps || Math.max(c, d) + t <= Math.min(a, b) - r + eps
        );
      });
      if (!clearance) {
        block('BLOCKED_OPENING', [...s.refs, ...other.refs], '洞口被相邻墙体封堵');
      }
    }
    const opening: Opening = {
      id: `${levelId }-${ kind }-${ ref(s.refs[0])}`,
      kind,
      levelId,
      wallId: wall.id,
      segment: 0,
      offset,
      width: end - offset,
      height,
      sill: kind === 'door' ? 0 : sill,
    } as Opening;
    return { opening, refs: s.refs };
  });
}
