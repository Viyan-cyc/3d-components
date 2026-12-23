import type {
  Affine, Issue, OptionsV1, XY,
} from './contracts';
import type { Drawing, Entity } from './read-dxf';

export interface Shape {
  handle: string;
  instances: string[];
  layer: string;
  type: string;
  ignored: boolean;
  points: XY[];
  label?: string;
}
export interface Plan2D {
  scale: number | null;
  transform: { forward: Affine; inverse: Affine } | null;
  shapes: Shape[];
  issues: Issue[];
  layers: string[];
  unresolved: number;
}
export function apply([a, b, c, d, e, f]: Affine, [x, y]: XY): XY {
  return [a * x + b * y + c, d * x + e * y + f];
}
function compose([a, b, c, d, e, f]: Affine, [g, h, i, j, k, l]: Affine): Affine {
  return [a * g + b * j, a * h + b * k, a * i + b * l + c, d * g + e * j, d * h + e * k, d * i + e * l + f];
}
function stop(code: string, ref: string, reason: string): never {
  throw Object.assign(new Error(reason), { code, ref });
}
const units = new Map([
  ['mm', 0.001],
  ['cm', 0.01],
  ['m', 1],
  ['in', 0.0254],
  ['ft', 0.3048],
]);
const point = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
function scaleOf(drawing: Drawing, o: OptionsV1, issues: Issue[]) {
  const bad = () => stop('INVALID_OPTIONS', 'options', '请检查版本、单位、楼层和图层设置');
  if (
    o?.version !== 1 ||
    (o.confirmScale !== undefined && typeof o.confirmScale !== 'boolean') ||
    (o.unit !== undefined && !units.has(o.unit)) ||
    (o.ignoreLayers !== undefined &&
      (!Array.isArray(o.ignoreLayers) || !o.ignoreLayers.every((x) => typeof x === 'string'))) ||
    (o.levels !== undefined &&
      (!Array.isArray(o.levels) ||
        o.levels.some((l) => !l?.id || !Number.isFinite(l.elevation) || !Number.isFinite(l.height) || l.height <= 0)))
  ) {
    bad();
  }
  const header = units.get(drawing.unit ?? '');
  let scale = units.get(o.unit ?? '') ?? header;
  if (o.calibration !== undefined) {
    const cal = o.calibration;
    if (
      !Array.isArray(cal?.points) ||
      cal.points.length !== 2 ||
      !cal.points.every(point) ||
      !Number.isFinite(cal.metres) ||
      cal.metres <= 0
    ) {
      stop('INVALID_CALIBRATION', 'calibration', '标定需两个有限坐标和正长度');
    }
    const [[x, y], [u, v]] = cal.points;
    scale = cal.metres / Math.hypot(x - u, y - v);
    if (!Number.isFinite(scale) || !scale || !Number.isFinite(1 / scale)) {
      stop('INVALID_CALIBRATION', 'calibration', '端点重合或比例超出范围');
    }
  }
  if (scale === undefined) {
    issues.push({
      code: 'UNIT_UNKNOWN',
      severity: 'blocking',
      refs: ['$INSUNITS'],
      reason: '缺少可用单位',
      action: '指定单位或两点实长',
    });
    return null;
  }
  const chosen = scale;
  if ([header, units.get(o.unit ?? '')].some((v) => v && Math.abs(v / chosen - 1) > 1e-6)) {
    const ok = o.confirmScale === true;
    issues.push({
      code: 'UNIT_CONFLICT',
      severity: ok ? 'warning' : 'blocking',
      refs: ['$INSUNITS', 'options'],
      reason: '标定、指定单位与图头存在冲突',
      action: ok ? '采用已确认比例' : '核对后设置 confirmScale，优先两点实长',
    });
    if (!ok) {
      return null;
    }
  }
  return scale;
}

export function normalizeDrawing(drawing: Drawing, options: OptionsV1 = { version: 1 }): Plan2D {
  const issues: Issue[] = [];
  const scale = scaleOf(drawing, options, issues);
  const s = scale ?? 1;
  const forward: Affine = [s, 0, 0, 0, -s, 0];
  const shapes: Shape[] = [];
  const layers = new Set(drawing.layers);
  const excluded = new Set(options.ignoreLayers);
  let expanded = 0;
  let unresolved = 0;
  let vertices = 0;
  let fieldsVisited = 0;
  let textLength = 0;
  const radians = Math.PI / 180;
  const active = new Set<string>();
  function visit(e: Entity, matrix: Affine, inherited: string, instances: string[], parentIgnored = false) {
    const field = (k: number) => e.fields.find(([n]) => n === k)?.[1];
    const handle = field(5) || `line-${ e.line}`;
    const ref = [...instances, handle].join('/');
    const malformed = (why: string) => stop('MALFORMED', ref, why);
    const budget = () => stop('LIMIT_EXCEEDED', ref, '展开数量或层级超限');
    fieldsVisited += e.fields.length + (e.vertices?.length ?? 0);
    if (fieldsVisited > 3000000 || ref.length > 1024 || (field(8)?.length ?? 0) > 1024) {
      budget();
    }
    if (++expanded > drawing.limits.expanded) {
      budget();
    }
    const numeric = (v?: string) => {
      if (!v || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v) || !Number.isFinite(Number(v))) {
        malformed('坐标或参数缺失、无效');
      }
      return Number(v);
    };
    const num = (k: number, fallback?: number) => {
      const v = field(k);
      return v === undefined && fallback !== undefined ? fallback : numeric(v);
    };
    const own = field(8) || '0';
    const layer = own === '0' ? inherited : own;
    layers.add(layer);
    const ignored = parentIgnored || excluded.has(layer);
    textLength += layer.length + ref.length + e.type.length;
    if (textLength > 16000000) {
      budget();
    }
    const reject = (reason: string) => {
      unresolved++;
      issues.push({
        code: 'UNSUPPORTED_ENTITY',
        severity: 'blocking',
        refs: [ref],
        reason,
        action: '核对图层或提供二维直线版本',
      });
    };
    const elevation = e.type === 'LWPOLYLINE' ? num(38, 0) : 0;
    if (elevation) {
      issues.push({
        code: 'PROJECTED_ELEVATION',
        severity: 'blocking',
        refs: [ref],
        reason: `平面多段线标高 ${ elevation }，预览仅投影 XY`,
        action: '核对楼层及标高后再建模',
      });
    }
    // Survey exporters can leave sub-micrometre residuals in XY drawings.
    // Do not flatten genuine elevations, slopes or tilted extrusion axes.
    const zTolerance = e.type === 'LINE' || e.type === 'ELLIPSE' ? 1e-7 / Math.max(1, s) : 0;
    const normalZ = num(230, 1);
    if (
      num(67, 0) ||
      (field(410) && field(410)?.toUpperCase() !== 'MODEL') ||
      Math.abs(num(210, 0)) > (e.type === 'ELLIPSE' ? 1e-12 : 0) ||
      Math.abs(num(220, 0)) > (e.type === 'ELLIPSE' ? 1e-12 : 0) ||
      (normalZ !== 1 && !(e.type === 'ELLIPSE' && Math.abs(Math.abs(normalZ) - 1) <= 1e-12)) ||
      Math.abs(num(30, 0)) > zTolerance ||
      Math.abs(num(31, 0)) > zTolerance ||
      (e.type !== 'LWPOLYLINE' && num(38, 0))
    ) {
      return reject('布局或非二维坐标');
    }
    let points: XY[] = [];
    let label: string | undefined;
    switch (e.type) {
      case 'INSERT': {
        const name = field(2)?.toUpperCase() ?? '';
        const block = drawing.blocks.get(name);
        if (!block) {
          return stop('MISSING_BLOCK', ref, `缺少块定义 ${ name}`);
        }
        if (active.has(name)) {
          stop('BLOCK_CYCLE', ref, `循环块 ${ name}`);
        }
        if (instances.length >= drawing.limits.depth) {
          budget();
        }
        if (num(70, 1) !== 1 || num(71, 1) !== 1) {
          return reject('阵列插入');
        }
        fieldsVisited += block.header.fields.length;
        if (fieldsVisited > 3000000) {
          budget();
        }
        const base = (k: number) => numeric(block.header.fields.find(([n]) => n === k)?.[1] ?? '0');
        if (base(30)) {
          return reject('非二维块基点');
        }
        const angle = num(50, 0) * radians;
        const x = num(41, 1);
        const y = num(42, 1);
        if (!x || !y) {
          malformed('块缩放不能为零');
        }
        const a = x * Math.cos(angle);
        const b = -y * Math.sin(angle);
        const d = x * Math.sin(angle);
        const f = y * Math.cos(angle);
        const local: Affine = [
          a,
          b,
          num(10) - a * base(10) - b * base(20),
          d,
          f,
          num(20) - d * base(10) - f * base(20),
        ];
        const next = compose(matrix, local);
        active.add(name);
        for (const item of block.items) {
          visit(item, next, layer, [...instances, handle], ignored);
        }
        active.delete(name);
        return;
      }
      case 'LINE':
        points = [
          [num(10), num(20)],
          [num(11), num(21)],
        ];
        break;
      case 'POLYLINE':
      case 'LWPOLYLINE': {
        if (
          num(70, 0) & 126 ||
          e.fields.some(([k, v]) => k === 42 && numeric(v)) ||
          e.vertices?.some((v) => v.fields.some(([k, t]) => (k === 30 || k === 42) && numeric(t)))
        ) {
          return reject('曲段或非二维多段线');
        }
        const coords = e.vertices?.flatMap((v) => v.fields) ?? e.fields;
        const values = (k: number) => coords.filter(([n]) => n === k).map(([, v]) => numeric(v));
        const xs = values(10);
        const ys = values(20);
        if (xs.length < 2 || xs.length !== ys.length || (!e.vertices && xs.length !== num(90))) {
          malformed('多段线顶点不完整');
        }
        points = xs.map((x, i) => [x, ys[i]]);
        if (num(70, 0) & 1) {
          points.push(points[0]);
        }
        break;
      }
      case 'ELLIPSE': {
        // DXF ELLIPSE stores WCS axes and radian parameters. The minor
        // axis follows extrusion cross major, including negative normals.
        const cx = num(10);
        const cy = num(20);
        const dx = num(11);
        const dy = num(21);
        const ratio = num(40);
        const start = num(41, 0);
        const turn = 2 * Math.PI;
        const end = num(42, turn);
        const sweep = end > start ? end - start : end - start + turn;
        if (!(ratio > 0 && ratio <= 1 && Math.hypot(dx, dy) > 0 &&
          start !== end && sweep > 0 && sweep <= turn + 1e-9)) {
          return reject('椭圆轴或参数区间无效');
        }
        const count = Math.max(2, Math.ceil(sweep / (2 * radians)));
        for (let i = 0; i <= count; i++) {
          const t = start + sweep * i / count;
          const p = Math.cos(t);
          const q = Math.sin(t) * ratio * Math.sign(normalZ);
          points.push([cx + dx * p - dy * q, cy + dy * p + dx * q]);
        }
        break;
      }
      case 'ARC': {
        const x = num(10);
        const y = num(20);
        const r = num(40);
        const start = num(50);
        const span = (((num(51) - start) % 360) + 360) % 360;
        if (!(r > 0 && span > 0)) {
          return reject('圆弧半径或角度无效');
        }
        const steps = Math.ceil(span / 2);
        for (let i = 0; i <= steps; i++) {
          const t = radians * (start + (span * i) / steps);
          points.push([x + r * Math.cos(t), y + r * Math.sin(t)]);
        }
        break;
      }
      case 'MTEXT':
      case 'TEXT':
      case 'DIMENSION':
        label =
          e.fields
            .filter(([k]) => k === 1 || (k === 3 && e.type === 'MTEXT'))
            .map(([, v]) => v)
            .join('') || '<>';
        points = [[num(10), num(20)]];
        break;
      default:
        return reject(`未处理 ${ e.type}`);
    }
    vertices += points.length;
    if (vertices > 1000000) {
      budget();
    }
    textLength += label?.length ?? 0;
    if (textLength > 16000000) {
      budget();
    }
    const mapped = points.map((p) => apply(matrix, p));
    if (mapped.some((p) => !point(p))) {
      malformed('变换溢出');
    }
    shapes.push({
      handle, layer, type: e.type, ignored, instances, points: mapped, label,
    });
  }
  for (const item of drawing.entities) {
    visit(item, forward, '0', []);
  }
  if (!shapes.some((p) => !p.ignored)) {
    issues.push({
      code: 'EMPTY_PLAN',
      severity: 'blocking',
      refs: ['ENTITIES'],
      reason: '无可用实体',
      action: '核对模型空间和排除图层',
    });
  }
  return {
    scale,
    transform: scale ? { forward, inverse: [1 / s, 0, 0, 0, -1 / s, 0] } : null,
    layers: [...layers],
    shapes,
    issues,
    unresolved,
  };
}
