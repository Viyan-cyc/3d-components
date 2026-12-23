import type { Shape } from './normalize';
import type { Level, OptionsV1, XY } from './contracts';
import type { Run } from './walls';
import type { Slab } from '../architecture/types';
import {
  block, eps, len, sub,
} from './walls.ts';

export interface BuildOptions extends Omit<OptionsV1, 'layerMap'> {
  id: string;
  wallWidth: number;
  fragment?: boolean;
  layerMap: Record<
    string,
    'wall' | 'edge' | 'door' | 'window' | 'boundary' | 'annotation' | 'stair' | 'well'
  >;
  frames?: Record<string, { levelId: string; origin: XY }>;
  inputSha256: string;
  optionsSha256: string;
}

export function byLevel(items: Shape[], opts: BuildOptions) {
  const levels = opts.levels ?? [];
  if (
    !levels.length ||
    new Set(levels.map((l) => l.id)).size !== levels.length ||
    levels.some((l, i) =>
      !l.id ||
        !Number.isFinite(l.elevation) ||
        !(l.height > 0) ||
        (i > 0 && l.elevation < levels[i - 1].elevation + levels[i - 1].height - eps))
  ) {
    block('LEVEL_UNALIGNED', [], '标高缺失、重叠或楼层顺序错误');
  }
  const grouped = levels.map((level) => ({ level, items: [] as Shape[], origin: null as XY | null }));
  for (const item of items) {
    if (item.ignored) {
      continue;
    }
    const frame =
      opts.frames?.[item.layer] ??
      (levels.length === 1 ? { levelId: levels[0].id, origin: [0, 0] as XY } : null);
    const row = grouped.find((g) => g.level.id === frame?.levelId);
    if (
      !frame ||
      !row ||
      !Array.isArray(frame.origin) ||
      frame.origin.length !== 2 ||
      !frame.origin.every(Number.isFinite) ||
      (row.origin && len(row.origin, frame.origin) > eps)
    ) {
      block('LEVEL_UNALIGNED', [item], '缺少或冲突的楼层基点');
    }
    row.origin = frame.origin;
    row.items.push({ ...item, points: item.points.map((p) => sub(p, frame.origin)) });
  }
  return grouped;
}

export function floor(level: Level, boundaries: Shape[], runs: Run[]): Slab {
  const p = boundaries[0]?.points ?? [];
  if (boundaries.length !== 1 || p.length !== 5 || len(p[0], p[4]) > eps) {
    block('BOUNDARY_UNKNOWN', boundaries, '需一条明确闭合的矩形楼板边界');
  }
  const xs = p.map((q) => q[0]);
  const zs = p.map((q) => q[1]);
  const x = Math.min(...xs);
  const z = Math.min(...zs);
  const width = Math.max(...xs) - x;
  const depth = Math.max(...zs) - z;
  if (width <= eps || depth <= eps || new Set(p.slice(0, 4).map((q) => q.join(','))).size !== 4) {
    block('BOUNDARY_UNKNOWN', boundaries, '边界退化');
  }
  for (let i = 0; i < 4; i++) {
    const a = p[i];
    const b = p[i + 1];
    const vertical = Math.abs(a[0] - b[0]) <= eps;
    const k = vertical ? 0 : 1;
    const j = 1 - k;
    if (Math.abs(a[k] - b[k]) > eps || Math.abs(Math.abs(a[j] - b[j]) - (vertical ? depth : width)) > eps) {
      block('BOUNDARY_UNKNOWN', boundaries, '仅支持轴对齐矩形');
    }
    let end = Math.min(a[j], b[j]);
    const spans = runs
      .filter((w) => Math.abs(w.a[k] - a[k]) <= eps && Math.abs(w.b[k] - a[k]) <= eps)
      .map((w) => [Math.min(w.a[j], w.b[j]), Math.max(w.a[j], w.b[j])])
      .sort((u, v) => u[0] - v[0]);
    for (const [start, stop] of spans) {
      if (start <= end + eps) {
        end = Math.max(end, stop);
      }
    }
    if (end < Math.max(a[j], b[j]) - eps) {
      block('MISSING_WALL', boundaries, '边界缺少连续外墙');
    }
  }
  for (const w of runs) {
    if ([w.a, w.b].some(([u, v]) => u < x - eps || u > x + width + eps || v < z - eps || v > z + depth + eps)) {
      block('WALL_OUTSIDE', w.refs, '墙体超出本层边界');
    }
  }
  return {
    id: `${level.id }-floor`,
    kind: 'slab',
    position: [x + width / 2, 0, z + depth / 2],
    rotation: [0, 0, 0],
    thickness: 0.18,
    width,
    depth,
    levelId: level.id,
  };
}
