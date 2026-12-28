
import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import {
  type Corner,
  EPS,
  type V2,
  type Vec3Tuple,
  computeCorner,
  dedupe,
  ensureCCW,
  ensureCW,
  filletPolyline,
  radiusAtWithDefault,
  signedArea,
  toShape2D,
  traceContour,
} from '../utils/filletUtils';
import type { GroupComponentOptions, IDisposable } from '../types';

// Re-export Vec3Tuple for backward compatibility
export type { Vec3Tuple };

// ===================== constants =====================

const MIN_HOLE_PATH_POINTS = 3;
const MIN_CLOSED_PATH_POINTS = 3;
const DEFAULT_RADIUS_SEGMENTS = 8;
const HOLE_OVERSIZE = 1;

// ===================== types =====================

/**
 * 单个墙洞（窗户 / 门）的配置。
 *
 * 墙洞画在墙的**立面**上，沿墙体厚度方向**贯通**（通过 CSG 实体布尔减运算挖出）。
 * 每个墙洞归属于某一段墙体（`segment`），并用该段的局部 2D 坐标描述轮廓。
 */
export interface WallHole {

  /** 所属墙段的索引。段 `i` 对应路径 `path[i] → path[i+1]`。 */
  segment: number;

  /**
   * 墙洞轮廓，该段的局部 2D 坐标 `[x, y]`，首尾自动闭合：
   *  - `x` = 沿该段直墙段的距离（从段起点计量，`0 … 段直墙长度`）
   *  - `y` = 高度（`0 … height`，`0` 为墙底）
   *
   * 例如一扇窗：`[[1.2, 0.9], [2.0, 0.9], [2.0, 1.6], [1.2, 1.6]]`。
   */
  path: [number, number][];

  /** 开口轮廓拐角的圆角半径。 @default 0 */
  radius?: number;

  /** 圆角分段数（越大越圆滑）。 @default 8 */
  radiusSegments?: number;
}

/** 单面墙的配置。 */
export interface WallData {

  /** 墙体中心线路径，XZ 平面坐标 `[x, y, z]`（y 被忽略，墙体从 y=0 向上生长）。 */
  path: Vec3Tuple[];

  /** 墙体厚度（向路径两侧各加厚 `width / 2`）。 */
  width: number;

  /** 墙体高度（沿 Y 轴挤出）。 */
  height: number;

  /**
   * 拐角圆角半径。可为：
   *  - 统一数值：所有拐角使用同一半径（全局值）；
   *  - 数组：按 `path` 顶点索引逐个指定，**有值用该值，`undefined` 回退到全局 `radius`**。
   *
   * 例如 `radius: [1, undefined, 0.5]` 表示第 0 个拐角 1、第 1 个用全局值、第 2 个 0.5。
   * 小于墙体半厚（`width / 2`）的半径会自动按直角处理（内侧无法圆角）。
   * @default 0
   */
  radius?: number | (number | undefined)[];

  /** 圆角分段数（越大越圆滑）。 @default 8 */
  radiusSegments?: number;

  /** 墙体首尾是否闭合（闭合时形成环形墙体）。 @default false */
  close?: boolean;

  /** Opt-in constant-width corners, adapted from d32cac1. */
  miter?: boolean;

  /**
   * 墙面贴图的 UV 映射方式（参考 {@link Path} 的 `uvMode`）。
   *
   * 默认 `ExtrudeGeometry` 的 UV 来自墙体俯视轮廓的 2D 形状坐标，与墙面毫无关系——
   * 贴上去的纹理（砖墙 / 窗户）会被任意拉伸错位。本组件会重算 UV，让纹理沿墙长、墙高铺贴：
   *  - `'repeat'`（默认）= 按物理尺寸平铺。立面用沿墙弧长和高度，顶底面用 XZ 平面坐标。
   *    一个 UV 单位 = 1 米，配合 `THREE.RepeatWrapping` 与 `texture.repeat` 即可重复贴图
   *    （如整面砖墙、一排等距窗户）。
   *  - `'stretch'` = 单张图集铺满整墙，上下为顶底面，中间左外右内。每条横带占图高的
   *    `width / (height + 2 * width)`，开口路径以行进方向右侧为外墙。
   *    开口路径的墙端与门窗洞口的切面复用顶部条带。
   *
   * 墙洞（窗 / 门）由 CSG 挖出，其表面 UV 由布尔运算插值继承，贴图会在开口周围连续过渡。
   * @default 'repeat'
   */
  uvMode?: 'repeat' | 'stretch';

  /** 图集图片的像素宽高比。提供时，内外墙各自等比铺满并居中裁切。 */
  atlasAspect?: number;

  /** 墙洞（窗户 / 门）列表，按 `segment` 归属到对应墙段，贯通墙体厚度。 */
  hole?: WallHole[];
}

/** Options for constructing a {@link Wall}. */
export interface WallOptions extends GroupComponentOptions {

  /** 一组墙体数据，每个元素绘制一面墙。 */
  walls: WallData[];

  /** 共享材质。所有墙体复用。不传则使用默认 `MeshStandardMaterial`（`dispose()` 时一并释放）。 */
  material?: THREE.Material;
}

// ===================== internal 2D helpers =====================

/** A straight run between (possibly rounded) corners. */
interface Run {
  // world XZ
  start: V2;
  // world XZ
  end: V2;
  len: number;
}

/** Decompose a world-XZ path into straight runs (for hole placement). */
const decomposePath = (input: V2[], radius: number[], close: boolean): Run[] => {
  const pts = dedupe(input);
  const n = pts.length;
  if (n < 2) {
    return [];
  }
  const nSeg = close ? n : n - 1;
  const cornerAt: (Corner | null)[] = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    const internal = close ? n >= MIN_CLOSED_PATH_POINTS : i >= 1 && i <= n - 2;
    if (!internal) {
      continue; // eslint-disable-line no-continue
    }
    cornerAt[i] = computeCorner(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], radius[i] ?? 0);
  }
  const runs: Run[] = [];
  for (let i = 0; i < nSeg; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const startC = cornerAt[i];
    const endC = cornerAt[(i + 1) % n];
    const start = startC ? startC.t2.clone() : a.clone();
    const end = endC ? endC.t1.clone() : b.clone();
    runs.push({ start, end, len: start.distanceTo(end) });
  }
  return runs;
};

// ===================== UV recalculation helpers =====================

/** Compute segment lengths and cumulative arc lengths for wall samples. */
const computeWallArcLengths = (samples: V2[], closed: boolean) => {
  const m = samples.length;
  const segLen = new Float64Array(m);
  for (let i = 0; i < m - 1; i++) {
    segLen[i] = samples[i].distanceTo(samples[i + 1]);
  }
  if (closed) {
    segLen[m - 1] = samples[m - 1].distanceTo(samples[0]);
  }
  const cum = new Float64Array(m);
  for (let i = 1; i < m; i++) {
    cum[i] = cum[i - 1] + segLen[i - 1];
  }
  const totalLen = closed ? cum[m - 1] + segLen[m - 1] : cum[m - 1];
  return { segLen, cum, totalLen };
};

/** Arc length data for projection. */
interface ArcLengthData {
  segLen: Float64Array;
  cum: Float64Array;
}

/** Project a point onto the closest wall segment and return its arc length. */
const projectToWallArc = (
  qx: number, qy: number,
  samples: V2[], segCount: number,
  arcData: ArcLengthData,
): number => {
  const m = samples.length;
  let bestDist = Infinity;
  let bestArc = 0;
  for (let s = 0; s < segCount; s++) {
    const a = samples[s];
    const b = samples[(s + 1) % m];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 > EPS ? ((qx - a.x) * dx + (qy - a.y) * dy) / len2 : 0;
    if (t < 0) {
      t = 0;
    } else if (t > 1) {
      t = 1;
    }
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const dd = (px - qx) * (px - qx) + (py - qy) * (py - qy);
    if (dd < bestDist) {
      bestDist = dd;
      bestArc = arcData.cum[s] + t * arcData.segLen[s];
    }
  }
  return bestArc;
};

/** 立面按中心线弧长和墙高平铺，顶底面按 XZ 平面平铺。 */
const applyWallUV = (
  geo: THREE.BufferGeometry,
  samples: V2[],
  closed: boolean,
): void => {
  const posAttr = geo.getAttribute('position');
  const normalAttr = geo.getAttribute('normal');
  const uvAttr = geo.getAttribute('uv');
  if (!posAttr || !uvAttr) {
    return;
  }

  const m = samples.length;
  if (m < 2) {
    return;
  }

  const { segLen, cum } = computeWallArcLengths(samples, closed);
  const segCount = closed ? m : m - 1;
  const count = posAttr.count;

  for (let i = 0; i < count; i++) {
    // 世界顶点 (x, y, z) → 中心线 shape space (x, -z)。
    const qx = posAttr.getX(i);
    const qy = -posAttr.getZ(i);
    if (normalAttr && Math.abs(normalAttr.getY(i)) > 0.99) {
      uvAttr.setXY(i, qx, qy);
    } else {
      const bestArc = projectToWallArc(qx, qy, samples, segCount, { segLen, cum });
      uvAttr.setXY(i, bestArc, posAttr.getY(i));
    }
  }
  uvAttr.needsUpdate = true;
};

// ===================== geometry builder helpers =====================

/** Intersect offset rails at corners for opt-in polygonal paths. */
const miterRails = (samples: V2[], halfWidth: number, close: boolean) => {
  const m = samples.length;
  const left: V2[] = [];
  const right: V2[] = [];
  for (let i = 0; i < m; i++) {
    // Intersect the two parallel offsets. A chord between neighbours
    // biases the normal towards the longer run and tapers the shorter one.
    const prev = samples[(i + m - 1) % m];
    const curr = samples[i];
    const next = samples[(i + 1) % m];
    const incoming = curr.clone().sub(prev).normalize();
    const outgoing = next.clone().sub(curr).normalize();
    if (!close && i === 0) {
      incoming.copy(outgoing);
    }
    if (!close && i === m - 1) {
      outgoing.copy(incoming);
    }
    const bisector = incoming.add(outgoing);
    const scale = Math.max(0.25, bisector.normalize().dot(outgoing));
    const nx = -bisector.y / scale;
    const ny = bisector.x / scale;
    left.push(new THREE.Vector2(samples[i].x + nx * halfWidth, samples[i].y + ny * halfWidth));
    right.push(new THREE.Vector2(samples[i].x - nx * halfWidth, samples[i].y - ny * halfWidth));
  }
  return { left, right };
};

/** Compute offset rails along sample normals. */
const computeOffsetRails = (samples: V2[], halfWidth: number, close: boolean) => {
  const m = samples.length;
  const left: V2[] = [];
  const right: V2[] = [];
  for (let i = 0; i < m; i++) {
    let tx: number;
    let ty: number;
    if (close) {
      const p0 = samples[(i - 1 + m) % m];
      const p2 = samples[(i + 1) % m];
      tx = p2.x - p0.x;
      ty = p2.y - p0.y;
    } else {
      const a = samples[Math.max(0, i - 1)];
      const b = samples[Math.min(m - 1, i + 1)];
      tx = b.x - a.x;
      ty = b.y - a.y;
    }
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl;
    const ny = tx / tl;
    left.push(new THREE.Vector2(samples[i].x + nx * halfWidth, samples[i].y + ny * halfWidth));
    right.push(new THREE.Vector2(samples[i].x - nx * halfWidth, samples[i].y - ny * halfWidth));
  }
  return { left, right };
};

/** Build closed annulus shape (outer contour + inner hole). */
const buildAnnulusShape = (left: V2[], right: V2[], shape: THREE.Shape): void => {
  const outer = Math.abs(signedArea(left)) >= Math.abs(signedArea(right))
    ? left : right;
  const inner = outer === left ? right : left;
  ensureCCW(outer);
  ensureCW(inner);
  traceContour(shape, outer);
  if (inner.length >= MIN_CLOSED_PATH_POINTS) {
    const ip = new THREE.Path();
    traceContour(ip, inner);
    shape.holes.push(ip);
  }
};

/** Build open outline shape (left + reversed right). */
const buildOutlineShape = (left: V2[], right: V2[], shape: THREE.Shape): void => {
  const outline: V2[] = [...left, ...right.reverse()];
  ensureCCW(outline);
  traceContour(shape, outline);
};

const atlasBand = (width: number, height: number): number => width / (height + 2 * width);

/** Split the cap strips at each rail sample so a closed wall has a single UV seam. */
const buildAtlasGeometry = (left: V2[], right: V2[], samples: V2[], data: WallData, close: boolean) => {
  const outerIsLeft = close && Math.abs(signedArea(left)) > Math.abs(signedArea(right));
  const outer = outerIsLeft ? left : right;
  const inner = outerIsLeft ? right : left;
  const outerArc = computeWallArcLengths(outer, close);
  const innerArc = computeWallArcLengths(inner, close);
  const centerArc = computeWallArcLengths(samples, close);
  const band = atlasBand(data.width, data.height);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices = outerIsLeft ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
  const addQuad = (points: V2[], heights: number[], us: number[], vs: number[]) => {
    for (const i of indices) {
      positions.push(points[i].x, heights[i], -points[i].y);
      uvs.push(us[i], vs[i]);
    }
  };
  const fraction = (arc: ReturnType<typeof computeWallArcLengths>, i: number) =>
    (arc.cum[i] ?? arc.totalLen) / (arc.totalLen || 1);
  const imageAspect = data.atlasAspect;
  const sideAspect = imageAspect && Number.isFinite(imageAspect) && imageAspect > 0
    ? imageAspect / (2 * (1 - 2 * band)) : 0;
  const sideScale = (length: number) => {
    const aspect = sideAspect ? length / (data.height * sideAspect) : 1;
    return { u: Math.min(1, aspect), v: Math.min(1, 1 / aspect) };
  };
  const outerScale = sideScale(outerArc.totalLen);
  const innerScale = sideScale(innerArc.totalLen);
  const outerV = (0.5 - band) * outerScale.v;
  const innerV = (0.5 - band) * innerScale.v;
  // U increases towards the viewer's right, regardless of path winding.
  const direction = outerIsLeft ? -1 : 1;
  const outerU = (i: number) => 0.25 + direction * outerScale.u * (fraction(outerArc, i) - 0.5) / 2;
  const innerU = (i: number) => 0.75 - direction * innerScale.u * (fraction(innerArc, i) - 0.5) / 2;
  const h = data.height;
  const segmentCount = close ? outer.length : outer.length - 1;
  for (let i = 0; i < segmentCount; i++) {
    const j = (i + 1) % outer.length;
    const a = outer[i]; const b = outer[j]; const c = inner[j]; const d = inner[i];
    const u0 = fraction(centerArc, i); const u1 = fraction(centerArc, i + 1);
    const o0 = outerU(i); const o1 = outerU(i + 1);
    const i0 = innerU(i); const i1 = innerU(i + 1);
    addQuad([a, b, b, a], [0, 0, h, h], [o0, o1, o1, o0], [0.5 - outerV, 0.5 - outerV, 0.5 + outerV, 0.5 + outerV]);
    addQuad([d, d, c, c], [0, h, h, 0], [i0, i0, i1, i1], [0.5 - innerV, 0.5 + innerV, 0.5 + innerV, 0.5 - innerV]);
    addQuad([a, b, c, d], [h, h, h, h], [u0, u1, u1, u0], [1, 1, 1 - band, 1 - band]);
    addQuad([a, d, c, b], [0, 0, 0, 0], [u0, u0, u1, u1], [0, band, band, 0]);
  }
  if (!close) {
    const last = outer.length - 1;
    addQuad([outer[0], outer[0], inner[0], inner[0]], [0, h, h, 0], [0, 1, 1, 0], [1, 1, 1 - band, 1 - band]);
    addQuad(
      [outer[last], inner[last], inner[last], outer[last]], [0, 0, h, h],
      [0, 0, 1, 1], [1, 1 - band, 1 - band, 1],
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
};

/**
 * Build the wall BODY as a single water-tight extruded footprint: the rounded thick-stroke
 * outline of the centerline (closed => outer rail + inner rail hole; open => single outline),
 * extruded upward by `height`. Smooth rounded corners, crisp edges, no seams.
 */
const buildBodyGeometry = (
  data: WallData,
  radius: number | number[],
  radiusSegments: number,
  close: boolean,
): THREE.BufferGeometry | null => {
  const halfWidth = data.width / 2;
  const centerline = data.path.map(toShape2D);
  const samples = filletPolyline(centerline, radius, radiusSegments, close);
  if (samples.length < 2) {
    return null;
  }

  const { left, right } = (data.miter ? miterRails : computeOffsetRails)(samples, halfWidth, close);
  if (data.uvMode === 'stretch') {
    return buildAtlasGeometry(left, right, samples, data, close);
  }
  const m = samples.length;
  const shape = new THREE.Shape();
  if (close && m >= MIN_CLOSED_PATH_POINTS) {
    buildAnnulusShape(left, right, shape);
  } else {
    buildOutlineShape(left, right, shape);
  }

  const geo = new THREE.ExtrudeGeometry(shape, { depth: data.height, bevelEnabled: false, steps: 1 });
  // shape space (x, -z, height) → world (x, height, z)
  geo.rotateX(-Math.PI / 2);
  // 用沿墙长 / 墙高的 UV 覆盖 ExtrudeGeometry 默认的俯视轮廓 UV（墙洞经 CSG 插值继承）。
  applyWallUV(geo, samples, close);
  return geo;
};

/**
 * Build one hole as a water-tight extruded prism in WORLD space, positioned/oriented on its
 * segment's face and oversized across so it cuts clean through the wall thickness.
 */
const buildHoleGeometry = (h: WallHole, runs: Run[], data: WallData): THREE.BufferGeometry | null => {
  // segment 是必填墙段索引。缺失 / NaN / 小数时会导致 runs[h.segment] 取到 undefined → run.len
  // 抛 TypeError → 整面墙构造失败退 fallback（实证：codegen 生成仓库时 hole 漏 segment，改墙色
  // 因此失效）。此处兜底：非法 segment 直接跳过该洞，墙体照常渲染（仅缺挖洞）。
  if (!Number.isInteger(h.segment) || h.segment < 0 || h.segment >= runs.length) {
    return null;
  }
  if (!Array.isArray(h.path) || h.path.length < MIN_HOLE_PATH_POINTS) {
    return null;
  }
  const run = runs[h.segment];
  if (run.len <= EPS) {
    return null;
  }

  const seg = h.radiusSegments ?? DEFAULT_RADIUS_SEGMENTS;
  const raw = h.path.map((p) => new THREE.Vector2(p[0], p[1]));
  const rounded = filletPolyline(raw, h.radius ?? 0, seg, true);
  if (rounded.length < MIN_HOLE_PATH_POINTS) {
    return null;
  }

  const shape = new THREE.Shape();
  traceContour(shape, rounded);

  // Oversized across so the prism pokes through both wall surfaces → clean boolean cut.
  const acrossDepth = data.width + HOLE_OVERSIZE;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: acrossDepth, bevelEnabled: false, steps: 1 });
  if (data.uvMode === 'stretch') {
    const { start, count } = geo.groups[1];
    const positions = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    const { totalLen } = computeWallArcLengths(rounded, true);
    const band = atlasBand(data.width, data.height);
    let distance = 0;
    for (let i = start; i < start + count; i += 6) {
      const edgeLength = Math.hypot(
        positions.getX(i + 1) - positions.getX(i),
        positions.getY(i + 1) - positions.getY(i),
      );
      for (let j = 0; j < 6; j++) {
        const u = (distance + ([1, 3, 4].includes(j) ? edgeLength : 0)) / totalLen;
        // Interpolation through the oversized cutter lands inside the band at the wall faces.
        const across = (positions.getZ(i + j) - HOLE_OVERSIZE / 2) / data.width;
        uv.setXY(i + j, u, 1 - across * band);
      }
      distance += edgeLength;
    }
  }

  // Orient: shape.x → along run, shape.y → up, shape.z → across; origin at run.start, centered across.
  const dx = (run.end.x - run.start.x) / run.len;
  const dy = (run.end.y - run.start.y) / run.len;
  const ax = -dy;
  const ay = dx;
  const mat = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(dx, 0, dy),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(ax, 0, ay),
  );
  const posX = run.start.x - (ax * acrossDepth) / 2;
  const posZ = run.start.y - (ay * acrossDepth) / 2;
  mat.setPosition(new THREE.Vector3(posX, 0, posZ));
  geo.applyMatrix4(mat);
  return geo;
};

/** Build one wall's final geometry: body minus all holes (CSG). */
const buildWallGeometry = (data: WallData, evaluator: Evaluator): THREE.BufferGeometry | null => {
  if (!Array.isArray(data.path) || data.path.length < 2 || data.width <= 0 || data.height <= 0) {
    return null;
  }
  const close = data.close === true && data.path.length >= MIN_CLOSED_PATH_POINTS;
  const radiusSegments = data.radiusSegments ?? DEFAULT_RADIUS_SEGMENTS;
  // Resolve per-vertex radii with global fallback:
  // scalar → all corners use the same radius; array → per-vertex, undefined → global value.
  // Then snap any radius <= halfWidth to 0 (sharp): a smaller radius makes the inner offset
  // rail self-intersect (negative inner radius) and corrupts the top-face triangulation,
  // and it can't be rounded on the inside anyway.
  const halfWidth = data.width / 2;
  const radiusInput = data.radius ?? 0;
  const globalR = typeof radiusInput === 'number' ? radiusInput : 0;
  const radii: number[] = data.path.map((_, i) => {
    const r = radiusAtWithDefault(radiusInput, globalR, i);
    return r > halfWidth ? r : 0;
  });

  const body = buildBodyGeometry(data, radii, radiusSegments, close);
  if (!body) {
    return null;
  }

  const holes = Array.isArray(data.hole) ? data.hole : [];
  if (holes.length === 0) {
    return body;
  }

  // Straight runs (world XZ) for hole placement.
  const runs = decomposePath(
    data.path.map((p) => new THREE.Vector2(p[0], p[2])),
    radii,
    close,
  );

  let current = new Brush(body);
  current.updateMatrixWorld();
  for (const h of holes) {
    const hg = buildHoleGeometry(h, runs, data);
    if (!hg) {
      continue; // eslint-disable-line no-continue
    }
    const hb = new Brush(hg);
    hb.updateMatrixWorld();
    current = evaluator.evaluate(current, hb, SUBTRACTION);
  }
  return current.geometry;
};

// ===================== Wall component =====================

/**
 * Wall — 墙体绘制组件。
 *
 * 每面墙先生成一个水密、带圆角的「厚路径挤出」实体（无缝、无割裂感），再用 CSG
 * （three-bvh-csg）从其上减去每个墙洞（窗 / 门）的棱柱——因此墙洞是真正的实体布尔开口，
 * 边缘干净、与墙体连续。
 *
 * **特性:**
 * - 继承 `THREE.Group`，可直接加入任意 Three.js 场景
 * - 墙体路径定义在 XZ 平面（y 被忽略），从 `y = 0` 向上生长至 `y = height`
 * - 每个拐角按 `radius` 倒圆角；数组形式可逐顶点指定，`undefined` 回退到全局值；
 *   `close = true` 时形成环形墙体
 * - 支持每段独立的墙洞（{@link WallHole}，窗 / 门），按段局部坐标描述并贯通墙体厚度
 * - `walls[].uvMode` 默认 `repeat`，按米平铺。设为 `stretch` 时使用单张图集：
 *   图片顶部为墙顶、底部为墙底，中间左半为外墙、右半为内墙。
 *   顶部和底部各占图片高度的 `width / (height + 2 * width)`。
 *   开放路径沿行进方向右侧为外墙，墙端和门窗洞口的切面复用顶部条带。
 *   可用 `walls[].atlasAspect` 传入图片像素宽度除以像素高度，内外墙各自按比例铺满并居中裁切。
 * - 所有墙体共享同一材质；未传入材质时使用默认 `MeshStandardMaterial`
 * - 实现 {@link IDisposable} —— `dispose()` 释放全部几何体（自建材质一并释放）
 *
 * @example
 * ```ts
 * import { Wall } from '@a3d/a3d-components/core';
 *
 * const wall = new Wall({
 *   walls: [
 *     {
 *       path: [[0, 0, 0], [6, 0, 0], [6, 0, 5], [0, 0, 5]],
 *       width: 0.25,
 *       height: 3,
 *       radius: 1,
 *       close: true,
 *       hole: [
 *         // 第 0 段（[0,0,0]→[6,0,0]）上的一扇门：沿墙 2~4m、高 0~2.1m
 *         { segment: 0, path: [[2, 0], [4, 0], [4, 2.1], [2, 2.1]] },
 *       ],
 *     },
 *   ],
 * });
 * scene.add(wall);
 * ```
 *
 * @extends THREE.Group
 *
 * Implements {@link IDisposable}.
 */
export class Wall extends THREE.Group implements IDisposable {
  private readonly material: THREE.Material;
  private readonly ownsMaterial: boolean;
  private readonly evaluator: Evaluator;

  constructor(options: WallOptions) {
    super();

    if (options.name) {
      this.name = options.name;
    }
    if (options.visible !== undefined) {
      this.visible = options.visible;
    }
    if (options.userData) {
      this.userData = { ...options.userData };
    }

    this.ownsMaterial = !options.material;
    this.material =
      options.material ??
      new THREE.MeshStandardMaterial({
        color: 0xb0b0b0,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.FrontSide,
      });

    this.evaluator = new Evaluator();
    this.evaluator.useGroups = false;

    const walls = Array.isArray(options.walls) ? options.walls : [];
    for (const data of walls) {
      const geometry = buildWallGeometry(data, this.evaluator);
      if (!geometry) {
        continue; // eslint-disable-line no-continue
      }
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.add(mesh);
    }

    if (options.children) {
      for (const child of options.children) {
        this.add(child);
      }
    }
  }

  /** 释放所有墙体几何体；若材质由本组件创建则一并释放。 */
  dispose(): void {
    this.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
      }
    });
    this.clear();
    if (this.ownsMaterial) {
      this.material.dispose();
    }
  }
}
