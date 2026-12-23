export { resolveFloorplan } from './floorplan.mjs';
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export { interpret } from './decisions.mjs';
export { classifyInk } from './context.mjs';
export function layerRole(name) {
  const s = name.toLowerCase().replace(/[_.$-]+/g, ' ');
  if (/矮墙|挡土墙|\b(parapet|retaining|sunken)\b/.test(s)) {
    return;
  }
  if (/窗帘|标注|注释|\b(dim|hatch|text|anno|demolition|grid|legend)\b/.test(s)) {
    return;
  }
  if (/墙|牆|\b(walls?|cutline|partition|masonry)\b/.test(s)) {
    return 'outline';
  }
  if (/门|門|\b(doors?|dr)\b/.test(s)) {
    return 'door';
  }
  if (/窗|\b(windows?|glazing|glaz|wind)\b/.test(s)) {
    return 'window';
  }
  if (/楼梯|樓梯|踏步|\b(stairs?|steps?)\b/.test(s)) {
    return 'stairs';
  }
}
export function discover(rows) {
  const layers = new Map();
  for (const r of rows) {
    if (r.ignored || !r.points.length || !layerRole(r.layer)) {
      continue;
    }
    if (!layers.has(r.layer)) {
      layers.set(r.layer, []);
    }
    layers.get(r.layer).push(r);
  }
  const key = (s) => s.toLowerCase().replace(/[_.$ -]|walls?|doors?|windows?|stairs?|cutline|steps|floor|墙|牆|门|窗|楼梯/g, '');
  const ranked = [];
  for (const [layer, list] of layers) {
    if (layerRole(layer) !== 'outline') {
      continue;
    }
    const roles = { [layer]: 'outline' };
    let score = Math.log1p(list.length);
    for (const [other, items] of layers) {
      const role = layerRole(other);
      if (role !== 'outline' && key(layer) === key(other)) {
        roles[other] = role; score += Math.log1p(items.length);
      }
    }
    ranked.push({ layer, roles, score });
  }
  ranked.sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best) {
    throw Error('未识别墙体图层，需核对图层语义');
  }
  if (ranked[1] && best.score - ranked[1].score < 0.2) {
    throw Error('存在等可信度的墙层，需要先分图');
  }
  for (const role of ['door', 'window', 'stairs']) {
    const names = [...layers.keys()].filter((k) => layerRole(k) === role);
    if (names.length === 1) {
      best.roles[names[0]] = role;
    }
  }
  return best;
}

export function clusters(rows, roles, gap = 2.4) {
  const selected = rows.filter((r) => !r.ignored && Object.hasOwn(roles, r.layer) && r.points.length);
  if (selected.length > 12000) {
    throw Error('分区实体过多');
  }
  const parents = selected.map((_, i) => i);
  function find(i) {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]]; i = parents[i];
    } return i;
  }
  const cells = new Map();
  let samples = 0; let checks = 0;
  for (const [i, r] of selected.entries()) {
    for (let j = 1; j < r.points.length; j++) {
      const p = r.points[j - 1]; const q = r.points[j]; const n = Math.max(1, Math.ceil(distance(p, q) / 0.75));
      if (n > 700 || !Number.isFinite(n)) {
        throw Error('建筑图层存在超长线段');
      }
      for (let k = 0; k <= n; k++) {
        if (++samples > 300000) {
          throw Error('分区采样超限');
        }
        const x = p[0] + (q[0] - p[0]) * k / n; const y = p[1] + (q[1] - p[1]) * k / n;
        const u = Math.floor(x / gap); const v = Math.floor(y / gap);
        for (let a = u - 1; a <= u + 1; a++) {
          for (let b = v - 1; b <= v + 1; b++) {
            for (const [s, t, index] of cells.get(`${a},${b}`) || []) {
              if (++checks > 15000000) {
                throw Error('分区比较超限');
              }
              if ((s - x) ** 2 + (t - y) ** 2 <= gap * gap) {
                parents[find(i)] = find(index);
              }
            }
          }
        }
        const id = `${u },${ v}`;
        if (!cells.has(id)) {
          cells.set(id, []);
        }
        const bucket = cells.get(id);
        if (!bucket.some(([s, t]) => (s - x) ** 2 + (t - y) ** 2 < 0.04)) {
          bucket.push([x, y, i]);
        }
      }
    }
  }
  const groups = new Map();
  for (const [i, r] of selected.entries()) {
    const id = find(i);
    if (!groups.has(id)) {
      groups.set(id, { bounds: [Infinity, Infinity, -Infinity, -Infinity], rows: [], counts: {} });
    }
    const g = groups.get(id); const b = g.bounds; const role = roles[r.layer];
    g.counts[role] = (g.counts[role] || 0) + 1;
    g.rows.push(r);
    for (const [x, y] of r.points) {
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
    }
  }
  return [...groups.values()].sort((a, b) => (b.counts.outline || 0) - (a.counts.outline || 0));
}

function anchors(group, roles) {
  const map = new Map();
  for (const r of group.rows) {
    const role = roles[r.layer];
    for (const [x, z] of r.points) {
      const id = [Math.round(x * 10), Math.round(z * 10)].join(',');
      if (!map.has(id)) {
        map.set(id, { x, z, role });
      }
    }
  }
  return [...map.values()];
}
export function align(base, next, roles) {
  const a = anchors(base, roles); const b = anchors(next, roles); const votes = new Map();
  if (a.length * b.length > 2000000) {
    return null;
  }
  for (const p of a) {
    for (const q of b) {
      if (p.role !== q.role) {
        continue;
      }
      const dx = p.x - q.x; const dz = p.z - q.z; const k = `${Math.round(dx * 5) },${ Math.round(dz * 5)}`;
      const t = votes.get(k) || { x: 0, z: 0, count: 0 };
      t.x += dx; t.z += dz; t.count++; votes.set(k, t);
    }
  }
  const results = [];
  for (const v of [...votes.values()].sort((u, value) => value.count - u.count).slice(0, 12)) {
    const shift = [v.x / v.count, v.z / v.count];
    let hits = 0;
    const used = new Set();
    for (const p of b) {
      const q = a.find((point) => p.role === point.role && !used.has(point) && Math.hypot(point.x - p.x - shift[0], point.z - p.z - shift[1]) <= 0.12);
      if (q) {
        hits++; used.add(q);
      }
    }
    results.push({ shift, hits, total: b.length });
  }
  return results.sort((first, second) => second.hits - first.hits)[0] || null;
}

// Seal narrow doorway gaps in plan, flood the exterior, then remove the seal.
// Interior voids are deliberately not treated as surveyed slab openings.
export function envelope(g, roles, radius = 3) {
  const [x, z, X, Z] = g.bounds; const step = 0.35; const margin = radius + 3;
  const corners = [[x, z], [X, z], [X, Z], [x, Z]];
  // Exact closed exterior for simple orthogonal plans; do not dilate surveyed edges.
  if (corners.every((a, i) => {
    const b = corners[(i + 1) % 4];
    return g.rows.some((r) => roles[r.layer] === 'outline' && r.points.some((p, j) => {
      const q = r.points[j + 1];
      return q && ((distance(a, p) < 1e-6 && distance(b, q) < 1e-6) || (distance(b, p) < 1e-6 && distance(a, q) < 1e-6));
    }));
  })) {
    return [corners];
  }
  const w = Math.ceil((X - x) / step) + 2 * margin + 1; const h = Math.ceil((Z - z) / step) + 2 * margin + 1;
  if (w * h > 400000 || w < 14 || h < 14) {
    throw Error('楼面范围不合理');
  }
  const mask = new Uint8Array(w * h);
  const disk = [];
  for (let i = -radius; i <= radius; i++) {
    for (let j = -radius; j <= radius; j++) {
      if (i * i + j * j <= radius * radius + 1) {
        disk.push(j * w + i);
      }
    }
  }
  for (const row of g.rows) {
    if (roles[row.layer] === 'stairs') {
      continue;
    }
    for (let i = 1; i < row.points.length; i++) {
      const a = row.points[i - 1]; const b = row.points[i]; const n = Math.ceil(distance(a, b) / step * 2);
      for (let k = 0; k <= n && n; k++) {
        const id = margin + Math.round((a[0] + (b[0] - a[0]) * k / n - x) / step) + w * (margin + Math.round((a[1] + (b[1] - a[1]) * k / n - z) / step));
        for (const d of disk) {
          mask[id + d] = 1;
        }
      }
    }
  }
  const queue = [0]; mask[0] = 2;
  for (let i = 0; i < queue.length; i++) {
    for (const d of [-1, 1, -w, w]) {
      const p = queue[i] + d;
      if (mask[p] === 0) {
        mask[p] = 2; queue.push(p);
      }
    }
  }
  const inside = new Set();
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== 2 && disk.every((d) => mask[i + d] !== 2)) {
      inside.add(i);
    }
  }
  const edges = new Map();
  for (const i of inside) {
    if (!inside.has(i - w)) {
      edges.set(i, i + 1);
    }
    if (!inside.has(i + 1)) {
      edges.set(i + 1, i + 1 + w);
    }
    if (!inside.has(i + w)) {
      edges.set(i + w + 1, i + w);
    }
    if (!inside.has(i - 1)) {
      edges.set(i + w, i);
    }
  }
  let best = []; let area = 0;
  while (edges.size) {
    const start = edges.keys().next().value; const points = [];
    let curr = start; let twice = 0;
    do {
      const next = edges.get(curr); edges.delete(curr);
      if (next === undefined) {
        curr = null; break;
      }
      const a = curr % w; const b = Math.floor(curr / w);
      points.push([x + (a - margin - 0.5) * step, z + (b - margin - 0.5) * step]);
      twice += a * Math.floor(next / w) - b * (next % w);
      curr = next;
    } while (curr !== start);
    if (curr === start && twice > area) {
      best = points; area = twice;
    }
  }
  if (area * step * step < 8 || best.length > 6000) {
    return [];
  }
  function simplify(points, eps, depth = 0) {
    const a = points[0]; const b = points.at(-1); const dx = b[0] - a[0]; const dy = b[1] - a[1]; const den = dx * dx + dy * dy;
    let index = -1; let max = eps;
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i]; const t = den ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / den)) : 0;
      const dist = Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
      if (dist > max) {
        index = i; max = dist;
      }
    }
    return index < 0 || depth >= 30 ? [a] : [...simplify(points.slice(0, index + 1), eps, depth + 1), ...simplify(points.slice(index), eps, depth + 1)];
  }
  const poly = simplify([...best, best[0]], 0.43);
  return poly.length >= 3 && poly.length <= 240 ? [poly] : [];
}

import { enrich, rectangle } from './symbols.mjs';
// A unique, closed shaft can tie two drawings with different local origins.
function anchor(rows, [x, y, u, v]) {
  const found = [];
  for (const r of rows) {
    if (r.ignored || !/(^|[ _.$-])lift($|[ _.$-])/i.test(r.layer) || !r.points.length ||
      !r.points.every(([a, b]) => x <= a && a <= u && y <= b && b <= v)) {
      continue;
    }
    const box = rectangle(r.points);
    if (!box || r.points.length !== 5 || Math.min(box.width, box.depth) < 1 || Math.max(box.width, box.depth) > 6) {
      continue;
    }
    found.push({ point: [box.position[0], box.position[2]], size: [box.width, box.depth].sort((a, b) => a - b), ref: [...r.instances, r.handle].join('/') });
  }
  return found.length === 1 ? found[0] : null;
}
import { surveyCandidate } from './recipe.mjs';
import { gridScale } from './grid-scale.mjs';
import { validateBuilding } from '@a3d/a3d-components/architecture';

function scale(rows, report) {
  if (report.unit === 'm' && report.metresPerUnit === 1) {
    return { origin: 'header', metresPerUnit: 1 };
  }
  if (report.unit == null) {
    const labels = [...new Set(rows.map((r) => r.layer))].filter((k) => /grid|网格/i.test(k) && /\b1\s*m\b/i.test(k.replaceAll('_', ' ')));
    if (labels.length === 1) {
      return gridScale(rows, report, labels[0]);
    }
  }
  if (report.metresPerUnit > 0 && report.transforms?.model?.forward) {
    return { origin: 'normalized', metresPerUnit: report.metresPerUnit };
  }
  throw Error('缺少可靠比例，不生成三维草案');
}
function floorOrder(name) {
  const s = name.toLowerCase().replaceAll('_', ' ');
  const basement = s.match(/(?:^|[ -])b(\d+)(?:[ .-]|$)/);
  if (basement) {
    return -Number(basement[1]);
  }
  if (/basement|地下室/.test(s)) {
    return -1;
  }
  if (/third/.test(s)) {
    return 3;
  }
  if (/fourth/.test(s)) {
    return 4;
  }
  if (/ground|首层|底层/.test(s)) {
    return 0;
  }
  if (/first/.test(s)) {
    return 1;
  }
  if (/second/.test(s)) {
    return 2;
  }
  const m = s.match(/(?:^|\s)(\d+)\s*(?:floor|f\b|层)/);
  return m ? Number(m[1]) : null;
}
const spans = (g) => [g.bounds[2] - g.bounds[0], g.bounds[3] - g.bounds[1]];
export function autoSurvey(inputs) {
  if (!inputs.length || inputs.length > 12 || new Set(inputs.map((i) => i.report.inputSha256)).size !== inputs.length) {
    throw Error('需要 1–12 份不同的 DXF');
  }
  const ordered = inputs.map((i, index) => ({ ...i, key: `sheet-${ index + 1}`, order: floorOrder(i.name) }));
  if (!ordered.some((i) => i.reading?.frames.length) && ordered.every((i) => i.order !== null) && new Set(ordered.map((i) => i.order)).size === inputs.length) {
    ordered.sort((a, b) => a.order - b.order);
  }
  const id = `Auto-${ ordered[0].report.inputSha256.slice(0, 10)}`;
  const candidate = {
    schemaVersion: 1, id, unit: 'm', levels: [], elements: [],
  };
  const trace = {
    status: 'needs-confirmation',
    trace: {},
    stairs: {},
    sources: [],
    assumptions: [
      '自动展示假设 · 仅选主建筑。楼板按平面外轮廓估算，未确认天井和楼梯开洞。门、窗、灯位均待复核。',
      '多图按可识别楼名或输入顺序排列。同图多区按墙线数量暂排，平面匹配不能证明楼层次序。层高统一假设 3.2 m。'],
  };
  let origin; let reference; let baseShaft;
  for (const [i, input] of ordered.entries()) {
    const { rows, report, key } = input;
    if (rows.length > 30000) {
      throw Error('自动分区超限');
    }
    const calibration = scale(rows, report); const { roles, layer } = discover(rows);
    if (input.reading) {
      for (const r of rows) {
        if (!r.decision || r.ignored) {
          continue;
        }
        const role = layerRole(r.layer);
        if (role) {
          roles[r.layer] = role;
        }
      }
    }
    const chosen = input.reading?.frames;
    const groups = chosen?.length ? chosen.map((f) => {
      const [x, z, u, v] = f.bounds;
      const subset = rows.filter((r) => !r.ignored && r.points.length && r.points.every(([a, b]) => a >= x && a <= u && b >= z && b <= v));
      if (rows.some((r) => roles[r.layer] === 'outline' && r.points.some(([a, b]) => a >= x && a <= u && b >= z && b <= v) && !subset.includes(r))) {
        throw Error('图框截断墙线，请调整');
      }
      const count = subset.filter((r) => roles[r.layer] === 'outline').length;
      if (count < 4) {
        throw Error('判读框内墙线不足');
      }
      return {
        bounds: f.bounds, rows: subset.filter((r) => Object.hasOwn(roles, r.layer)), counts: { outline: count }, reading: f,
      };
    }) : clusters(rows, roles);
    const main = groups[0];
    if (!main || main.counts.outline < 4 || Math.min(...spans(main)) < 2) {
      throw Error('没有可信主图框');
    }
    const shaft = anchor(rows, main.bounds);
    let match = { shift: [0, 0], method: 'source' };
    if (!reference) {
      baseShaft = shaft;
      reference = main.bounds; origin = [(reference[0] + reference[2]) / 2, (reference[1] + reference[3]) / 2];
    }
    const [x, y, u, v] = main.bounds;
    if (i && !chosen?.length) {
      const overlap = Math.max(0, Math.min(u, reference[2]) - Math.max(x, reference[0])) * Math.max(0, Math.min(v, reference[3]) - Math.max(y, reference[1]));
      if (overlap / ((u - x) * (v - y)) < 0.35) {
        const fail = () => {
          throw Error('多图共用坐标证据不足，请先逐图审阅');
        };
        if (!shaft || !baseShaft || shaft.size.some((w, j) => Math.abs(w - baseShaft.size[j]) > 0.02)) {
          fail();
        }
        const shift = baseShaft.point.map((p, j) => p - shaft.point[j]);
        const moved = main.bounds.map((p, j) => p + shift[j % 2]);
        if (moved.some((p, j) => Math.abs(p - reference[j]) > 0.15)) {
          fail();
        }
        match = { shift, method: 'shaft-and-envelope', refs: [baseShaft.ref, shaft.ref] };
        trace.assumptions.push(`${key} 按唯一井道中心及四边外轮廓平移对齐，仍需核查平面方向。`);
      }
    }
    const frames = chosen?.length ? groups.map((g) => ({ g, match: { method: 'reviewed', shift: origin.map((a, indexInGroup) => a - g.reading.anchor[indexInGroup]) } })) : [{ g: main, match }];
    if (!chosen?.length && inputs.length === 1) {
      for (const g of groups.slice(1, 12)) {
        if (g.counts.outline < 4 || Math.min(...spans(g)) < 2 || g.rows.length < 10) {
          continue;
        }
        const m = align(main, g, roles);
        if (!m || m.hits < 10 || m.hits / m.total < 0.1) {
          continue;
        }
        if (frames.some(({ g: a }) => a.bounds[0] < g.bounds[2] + 1 && g.bounds[0] < a.bounds[2] + 1 && a.bounds[1] < g.bounds[3] + 1 && g.bounds[1] < a.bounds[3] + 1)) {
          continue;
        }
        frames.push({ g, match: m });
      }
    }
    let elevation = candidate.levels.length ? candidate.levels.at(-1).elevation + candidate.levels.at(-1).height : 0;
    const levels = frames.map(({ g, match: alignment }, j) => {
      const n = candidate.levels.length + j;
      let footprints = envelope(g, roles);
      // Where a narrow gap leaks a large chamber, require a stable area at two scales.
      const area = ([poly]) => poly ? Math.abs(poly.reduce((sum, [coordinate, z], indexInGroup) => {
        const q = poly[(indexInGroup + 1) % poly.length];
        return sum + (coordinate - poly[0][0]) * (q[1] - poly[0][1]) - (z - poly[0][1]) * (q[0] - poly[0][0]);
      }, 0)) / 2 : 0;
      const wider = envelope(g, roles, 5); const size = area(wider);
      if (size > area(footprints) * 1.15 && size > 0 && Math.abs(area(envelope(g, roles, 7)) - size) < size * 0.04) {
        footprints = wider;
        trace.assumptions.push(`${key} 第 ${n + 1} 区存在较宽断口，按两档封闭面积相近的范围补估楼面，须核实是否为室外。`);
      }
      if (!footprints.length) {
        trace.assumptions.push(`第 ${n + 1} 区未找到可用楼面边界。`);
      }
      const height = g.reading?.height ?? 3.2; const base = elevation;
      elevation += height;
      return {
        id: `L${ n + 1}`, name: g.reading?.name ?? (`第 ${n + 1} 层（推断）`), bounds: g.reading?.bounds ?? g.bounds.map((q, k) => q + (k < 2 ? -0.5 : 0.5)), shift: alignment.shift, height, elevation: base, footprints,
      };
    });
    const recipe = {
      version: 1, id, sourceSha256: report.inputSha256, origin, unit: 'm', layerRoles: roles, levels, assumptions: [],
    };
    const run = () => surveyCandidate(rows, { ...report, unit: 'm', metresPerUnit: 1 }, recipe, true);
    let result;
    try {
      result = run();
    } catch (err) {
      if (err.message !== 'wall segment review limit' || !rows.some((r) => r.layer === layer && r.type === 'LWPOLYLINE')) {
        throw err;
      }
      roles[layer] = 'outline-polyline';
      trace.assumptions.push(`${key} 墙段超过配对上限，只用轻量多段线，可能漏墙。`);
      result = run();
    }
    candidate.levels.push(...result.candidate.levels); candidate.elements.push(...result.candidate.elements);
    Object.assign(trace.stairs, result.trace.stairs);
    for (const [ref, value] of Object.entries(result.trace.trace)) {
      trace.trace[ref] = { ...value, key };
    }
    trace.sources.push({
      key,
      reading: input.reading,
      name: input.name,
      floorOrder: input.order,
      calibration,
      recipe,
      counts: result.trace.counts,
      review: result.trace.review,
      frames: frames.map((f) => f.match),
      excluded: groups.filter((g) => !frames.some((f) => f.g === g)).map((g) => ({ bounds: g.bounds, counts: g.counts })),
    });
  }
  if (ordered.some((i) => i.reading?.frames.length)) {
    trace.assumptions[0] = '按判读记录的图框和锚点建立展示模型，图框以外的方案不属于交付范围。';
    trace.assumptions[1] = `按判读记录或默认展示值排列楼层，未独立测量。${ candidate.levels.map((l) => `${l.name } ${ l.height } m`).join('，')}`;
  }
  enrich(candidate, trace, ordered);
  if (candidate.elements.length > 5000 || !validateBuilding(candidate).ok) {
    throw Error('合并结果超限或结构校验失败');
  }
  return { candidate, trace };
}
