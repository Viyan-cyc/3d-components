import { validateBuilding } from '@a3d/a3d-components/architecture';
import type { BuildingDocument, Element, Slab } from '../architecture/types';
import type { ConversionResultV1, ReportV1, Source } from './contracts';
import { apply, type Plan2D, type Shape } from './normalize.ts';
import { overlay } from './overlay.ts';
import {
  block, len, ref, sub, walls,
} from './walls.ts';
import { openings } from './openings.ts';
import { byLevel, floor, type BuildOptions } from './levels.ts';

export function reconstruct(plan: Plan2D, opts: BuildOptions): ConversionResultV1 {
  const issues = [...plan.issues];
  const ignored = plan.shapes.filter((s) => s.ignored || opts.layerMap[s.layer] === 'annotation').length;
  const unit = (
    [
      ['mm', 0.001],
      ['cm', 0.01],
      ['m', 1],
      ['in', 0.0254],
      ['ft', 0.3048],
    ] as const
  ).find(([, v]) => plan.scale !== null && Math.abs(v / plan.scale - 1) < 1e-8)?.[0];
  const report: ReportV1 = {
    version: 1,
    status: 'needs-confirmation',
    toolVersion: '0.3.0-dev',
    inputSha256: opts.inputSha256,
    optionsSha256: opts.optionsSha256,
    unit: unit ?? null,
    transforms: Object.create(null),
    issues,
    assumptions: [],
    entities: {
      total: plan.shapes.length + plan.unresolved,
      ignored,
      used: plan.shapes.length - ignored,
      unresolved: plan.unresolved,
    },
  };
  const sources: Record<string, Source[]> = Object.create(null);
  const needs = (): ConversionResultV1 => ({
    exit: 2,
    report: { ...report, status: 'needs-confirmation' },
    overlay: overlay(plan),
  });
  const roles = new Set(['wall', 'edge', 'door', 'window', 'boundary', 'annotation', 'stair', 'well']);
  const unknown = plan.shapes.filter((s) => !s.ignored &&
    (!Object.hasOwn(opts.layerMap, s.layer) || !roles.has(opts.layerMap[s.layer])));
  for (const s of unknown) {
    issues.push({
      code: 'UNKNOWN_LAYER',
      severity: 'blocking',
      refs: [ref(s)],
      reason: `未确认图层 ${ s.layer}`,
      action: '明确映射或排除',
    });
  }
  report.entities.used -= unknown.length;
  report.entities.unresolved += unknown.length;
  if (issues.some((i) => i.severity === 'blocking')) {
    return needs();
  }
  const elements: Element[] = [];
  try {
    if (!unit || !plan.transform || !plan.scale) {
      block('UNIT_UNKNOWN', [], '请确认原图单位及标定');
    }
    if (opts.fragment !== undefined && typeof opts.fragment !== 'boolean') {
      block('REQUEST_INVALID', [], '局部模式须明确指定布尔值');
    }
    if (!opts.id || ![opts.inputSha256, opts.optionsSha256].every((v) => /^[a-f0-9]{64}$/.test(v))) {
      block('REQUEST_INVALID', [], '缺少工程标识或摘要');
    }
    const lookup = new Map(plan.shapes.map((s) => [ref(s), s]));
    if (lookup.size !== plan.shapes.length) {
      block('DUPLICATE_SOURCE', [], '原图实体标识重复');
    }
    const inverse = plan.transform.inverse;
    const add = (obj: Element, refs: Shape[]) => {
      elements.push(obj);
      sources[obj.id] = refs.map((s) => ({
        layer: s.layer,
        handle: s.handle,
        instances: s.instances,
        points: (lookup.get(ref(s)) ?? block('UNKNOWN_SOURCE', [s], '来源丢失')).points.map((p) => apply(inverse, p)),
        origin: 'measured',
      }));
    };
    const levels = opts.levels ?? [];
    if (opts.fragment && levels.length !== 1) {
      block('BOUNDARY_UNKNOWN', [], '局部模式仅用于单层片段');
    }
    const heights = opts.heightDefaults;
    report.assumptions.push('楼层、图层、洞口高度与中心线墙厚采用显式选项。双边墙厚按边距量取。');
    if (opts.fragment) {
      report.assumptions.push('仅为指定局部墙段，不生成楼板或完整房间。');
    } else {
      report.assumptions.push('边界为外墙中心线，楼板厚度默认 0.18 m。多层仅平移对齐，不推断楼梯连通。');
    }
    let first: Slab | undefined;
    for (const { level, items, origin } of byLevel(plan.shapes, opts)) {
      if (!origin) {
        block('LEVEL_UNALIGNED', [], '楼层无图元或缺少定位基准');
      }
      const [x, z] = origin;
      const s = plan.scale;
      report.transforms[level.id] = {
        forward: [s, 0, -x, 0, -s, -z],
        inverse: [1 / s, 0, x / s, 0, -1 / s, -z / s],
      };
      const pick = (role: string) => items.filter((i) => opts.layerMap[i.layer] === role);
      if (pick('well').length || pick('stair').length) {
        block(
          'BLOCKED_STAIR',
          [...pick('well'), ...pick('stair')],
          '梯井及楼梯净空尚不能自动确认，停止生成楼板',
        );
      }
      const { runs, joints } = walls(pick('wall'), pick('edge'), opts.wallWidth, level.id);
      report.assumptions.push(`${level.id } 墙交点与接角 ${ joints.length } 处`);
      if (!opts.fragment) {
        const bounds = pick('boundary');
        const slab = floor(level, bounds, runs);
        if (
          first &&
          len(
            [slab.position[0] - slab.width / 2, slab.position[2] + slab.depth / 2],
            [first.position[0] - first.width / 2, first.position[2] + first.depth / 2],
          ) > 0.001
        ) {
          block('LEVEL_UNALIGNED', bounds, '楼层西南基点未对齐');
        }
        first ??= slab;
        add(slab, bounds);
      } else if (pick('boundary').length) {
        block('BOUNDARY_UNKNOWN', pick('boundary'), '完整边界不可按片段处理');
      }
      for (const w of runs) {
        const [dx, dz] = sub(w.b, w.a);
        const height = heights?.wall ?? level.height;
        if (!Number.isFinite(w.width) || w.width <= 0 || height > level.height + 0.001) {
          block('INVALID_WALL', w.refs, '墙厚或墙高无效');
        }
        add(
          {
            kind: 'wall',
            id: w.id,
            levelId: level.id,
            width: w.width,
            height,
            position: [w.a[0], 0, w.a[1]],
            rotation: [0, 0, 0],
            path: [
              [0, 0, 0],
              [dx, 0, dz],
            ],
            close: false,
          },
          w.refs,
        );
      }
      for (const kind of ['door', 'window'] as const) {
        const candidates = pick(kind);
        if (!candidates.length) {
          continue;
        }
        const h = heights?.[kind];
        const sill = kind === 'door' ? 0 : heights?.sill;
        if (!h || sill === undefined) {
          block('HEIGHT_UNKNOWN', candidates, '缺少开口高度或窗台');
        }
        for (const { opening, refs } of openings(candidates, kind, runs, level.id, h, sill)) {
          add(opening, refs);
        }
      }
    }
    const building: BuildingDocument = {
      schemaVersion: 1, id: opts.id, unit: 'm', levels, elements,
    };
    const result = validateBuilding(building);
    if (!result.ok) {
      for (const diag of result.diagnostics) {
        issues.push({
          code: diag.code,
          severity: 'blocking',
          refs: [diag.elementId, diag.fieldPath],
          reason: diag.message,
          action: diag.suggestion,
        });
      }
      return needs();
    }
    return {
      exit: 0,
      report: { ...report, status: 'ready', unit },
      building,
      sources,
      overlay: overlay(plan),
    };
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && 'refs' in error)) {
      throw error;
    }
    issues.push({
      code: String(error.code),
      refs: error.refs as string[],
      severity: 'blocking',
      reason: error.message,
      action: '核对源图与楼层、图层参数',
    });
    return needs();
  }
}
