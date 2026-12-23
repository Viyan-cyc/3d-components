import { orientedBounds } from './evidence.mjs';
// Only explicitly named plan symbols are eligible. Coordinates are already metric XZ.
const models = {
  sofa: 0.82, bed: 0.62, desk: 0.75, table: 0.76, case: 1.9, rug: 0.025, coffee: 0.42, plant: 1.1, bench: 0.5,
};
const names = {
  沙发: 'sofa', 床: 'bed', 书桌: 'desk', 餐桌: 'table', 衣柜: 'case', 地毯: 'rug', 茶几: 'coffee', 绿植: 'plant', wardrobe: 'case', cabinet: 'case', couch: 'sofa', bookcase: 'case', nightstand: 'table', doublebed: 'bed', 单人床: 'bed', 双人床: 'bed', 茶几桌: 'coffee', 柜: 'case',
};
const ref = (r) => [...r.instances, r.handle].join('/');
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function symbol(layer) {
  if (/下沉庭院|下沉花园|(?:^|[-_ ])sunken(?:$|[-_ ])/i.test(layer)) {
    return 'sunken';
  }
  if (/挡土墙|(?:^|[-_ ])retaining(?:$|[-_ ])/i.test(layer)) {
    return 'retaining';
  }
  if (/矮墙|(?:^|[-_ ])parapet(?:$|[-_ ])/i.test(layer)) {
    return 'parapet';
  }
  const tokens = layer.toLowerCase().split(/[ _.$-]+/);
  for (const t of tokens) {
    if (Object.hasOwn(models, t)) {
      return t;
    }
    if (Object.hasOwn(names, t)) {
      return names[t];
    }
    if (['courtyard', 'lift', 'stairwell', 'lightwell', 'double', 'sliding', 'pocket'].includes(t)) {
      return t;
    }
  }
}
export function rectangle(points) {
  const p = points.slice();
  if (p.length === 5 && gap(p[0], p[4]) < 0.002) {
    p.pop();
  }
  if (p.length !== 4) {
    return;
  }
  const edges = p.map((a, i) => [p[(i + 1) % 4][0] - a[0], p[(i + 1) % 4][1] - a[1]]);
  const [u, v] = edges; const width = Math.hypot(...u); const depth = Math.hypot(...v);
  if (Math.min(width, depth) < 0.05 || Math.max(width, depth) > 100 ||
    Math.abs(u[0] * v[0] + u[1] * v[1]) > width * depth * 0.005 ||
    [0, 1].some((i) => Math.hypot(edges[i][0] + edges[i + 2][0], edges[i][1] + edges[i + 2][1]) > 0.01)) {
    return;
  }
  const x = (p[0][0] + p[2][0]) / 2; const z = (p[0][1] + p[2][1]) / 2;
  return {
    position: [x, 0, z], rotation: [0, -Math.atan2(u[1], u[0]), 0], width, depth,
  };
}
function cut(doc, trace, level, box, key, r, method) {
  const [x,, z] = box.position;
  const slab = doc.elements.find((s) => s.kind === 'slab' && s.levelId === level.id && !s.well &&
 Math.abs(x - s.position[0]) + box.width / 2 < s.width / 2 && Math.abs(z - s.position[2]) + box.depth / 2 < s.depth / 2);
  if (!slab) {
    // A void may cross several coplanar slabs. Preserve the single-slab stair contract where possible.
    const plans = [];
    let removed = 0;
    for (const s of doc.elements) {
      if (s.kind !== 'slab' || s.levelId !== level.id || s.well || s.rotation?.[1]) {
        continue;
      }
      const [a,, b] = s.position;
      const L = a - s.width / 2; const R = a + s.width / 2; const T = b - s.depth / 2; const B = b + s.depth / 2;
      const l = Math.max(x - box.width / 2, L); const h = Math.min(x + box.width / 2, R); const t = Math.max(z - box.depth / 2, T); const f = Math.min(z + box.depth / 2, B);
      if (h - l < 1e-6 || f - t < 1e-6) {
        continue;
      }
      removed += (h - l) * (f - t);
      const rects = [[L, T, l, B], [h, T, R, B], [l, T, h, t], [l, f, h, B]].filter(([x0, z0, x1, z1]) => x1 - x0 > 1e-6 && z1 - z0 > 1e-6);
      plans.push({ s, rects });
    }
    if (!plans.length || Math.abs(removed - box.width * box.depth) > 0.0001) {
      return null;
    }
    for (const { s, rects } of plans) {
      const pieces = rects.map(([x0, z0, x1, z1], i) => {
        const id = `${s.id }-slice${ i}`;
        trace.trace[id] = { ...trace.trace[s.id], cut: { method, key, ref: ref(r) } };
        return {
          ...s, id, width: x1 - x0, depth: z1 - z0, position: [(x0 + x1) / 2, 0, (z0 + z1) / 2],
        };
      });
      doc.elements.splice(doc.elements.indexOf(s), 1, ...pieces); delete trace.trace[s.id];
    }
    return true;
  }
  const [a,, b] = slab.position;
  const well = {
    x: x - a, z: z - b, width: box.width, depth: box.depth,
  };
  const source = trace.trace[slab.id];
  if (method === 'stairwell') {
    slab.well = well; source.cut = { method, key, ref: ref(r) }; return slab;
  }
  // Partition a slab into four non-overlapping pieces, leaving room for another well.
  const L = a - slab.width / 2; const R = a + slab.width / 2; const T = b - slab.depth / 2; const B = b + slab.depth / 2;
  const l = x - box.width / 2; const h = x + box.width / 2; const t = z - box.depth / 2; const f = z + box.depth / 2;
  const pieces = (method === 'lightwell' ? [[L, T, R, t], [L, f, R, B], [L, t, l, f], [h, t, R, f]] : [[L, T, l, B], [h, T, R, B], [l, T, h, t], [l, f, h, B]]).map(([x0, z0, x1, z1], i) => {
    const id = `${slab.id }-cut${ i}`;
    trace.trace[id] = { ...source, cut: { method, key, ref: ref(r) } };
    return {
      ...slab, id, position: [(x0 + x1) / 2, 0, (z0 + z1) / 2], width: x1 - x0, depth: z1 - z0,
    };
  });
  doc.elements.splice(doc.elements.indexOf(slab), 1, ...pieces); delete trace.trace[slab.id];
  return pieces[0];
}
// Numbered closed tread contours carry direction; do not infer it from drawing order.
export function flight(rows, height) {
  if (rows.length < 3 || rows.length > 96 || height / rows.length < 0.1 || height / rows.length > 0.23) {
    return;
  }
  const sorted = [...rows].sort((a, b) => a.order - b.order);
  const steps = [];
  for (const [i, r] of sorted.entries()) {
    if (r.order !== i + 1 || r.points.length < 4 || r.points.length > 33 || gap(r.points[0], r.points.at(-1)) > 0.002) {
      return;
    }
    const poly = r.points.slice(0, -1);
    const area = Math.abs(poly.reduce((sum, [x, y], j) => sum + x * poly[(j + 1) % poly.length][1] - y * poly[(j + 1) % poly.length][0], 0)) / 2;
    if (!Number.isFinite(area) || area < 0.045 || area > 12) {
      return;
    }
    // A riser must not turn back onto an already occupied tread.
    if (steps.some((s) => s.poly.length === poly.length && s.poly.every((p) => poly.some((q) => gap(p, q) < 0.002)))) {
      return;
    }
    const prev = steps.at(-1)?.poly;
    if (prev && !prev.some((p) => poly.some((q) => gap(p, q) < 0.02))) {
      return;
    }
    steps.push({
      poly, top: height * (i + 1) / rows.length, ref: ref(r.r), key: r.key,
    });
  }
  return steps;
}
// Join a run of crossed cabinet bays only along their common depth.
export function cabinetRuns(marks) {
  const groups = new Map(); const rest = [];
  const order = new Map(marks.map((m, i) => [m.r, i]));
  for (const m of marks) {
    if (m.type !== 'case' || m.refs?.length !== 3) {
      rest.push(m); continue;
    }
    const box = rectangle(m.points);
    if (!box) {
      rest.push(m); continue;
    }
    let a = -box.rotation[1] + (box.width < box.depth ? Math.PI / 2 : 0);
    a = ((a % Math.PI) + Math.PI) % Math.PI;
    if (Math.abs(a - Math.PI) < 1e-6) {
      a = 0;
    }
    const c = Math.cos(a); const s = Math.sin(a); const [x,, z] = box.position;
    const u = x * c + z * s; const v = z * c - x * s; const w = Math.max(box.width, box.depth); const d = Math.min(box.width, box.depth);
    const key = [m.key, m.level.id, a.toFixed(4), v.toFixed(3), d.toFixed(3)].join('/');
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push({
      m, u, v, w, d, c, s,
    });
  }
  for (const group of groups.values()) {
    group.sort((a, b) => a.u - b.u);
    for (let i = 0; i < group.length;) {
      const {
        m, u, v, w, d, c, s,
      } = group[i++];
      const refs = [...m.refs]; const left = u - w / 2;
      let right = u + w / 2;
      while (i < group.length) {
        const next = group[i];
        if (Math.abs(next.u - next.w / 2 - right) > 0.012 || next.u + next.w / 2 - left > 8) {
          break;
        }
        refs.push(...next.m.refs); right = next.u + next.w / 2; i++;
      }
      if (refs.length === m.refs.length) {
        rest.push(m); continue;
      }
      const at = (x, y) => [x * c - y * s, x * s + y * c];
      const points = [at(left, v - d / 2), at(right, v - d / 2), at(right, v + d / 2), at(left, v + d / 2), at(left, v - d / 2)];
      rest.push({ ...m, points, refs });
    }
  }
  return rest.sort((a, b) => order.get(a.r) - order.get(b.r));
}
export function enrich(doc, trace, inputs) {
  const marks = []; const numbered = [];
  trace.unresolvedSymbols = []; trace.furnitureReview = [];
  for (const s of trace.sources) {
    const rows = inputs.find((i) => i.report.inputSha256 === s.recipe.sourceSha256).rows;
    for (const l of s.recipe.levels) {
      const [L, T, R, B] = l.bounds;
      const groups = new Map(); const diagonals = new Map();
      const coord = ([x, z]) => [x + l.shift[0] - s.recipe.origin[0], z + l.shift[1] - s.recipe.origin[1]];
      const pointKey = (p) => p.map((v) => Math.round(v * 100)).join(',');
      const lineKey = (a, b) => [pointKey(a), pointKey(b)].sort().join('/');
      for (const r of rows) {
        if (r.ignored || r.points.length !== 2 || !['LINE', 'LWPOLYLINE'].includes(r.type)) {
          continue;
        }
        const [a, b] = r.points.map(coord);
        diagonals.set(lineKey(a, b), ref(r));
      }
      for (const r of rows) {
        if (!r.ignored && r.blocks?.length && r.instances.length && r.points.length && r.points.every(([x, z]) => x >= L && x <= R && z >= T && z <= B)) {
          const n = r.blocks.findLastIndex((name) => Object.hasOwn(models, symbol(name)));
          if (n >= 0) {
            const id = r.instances.slice(0, n + 1).join('/');
            if (!groups.has(id)) {
              groups.set(id, {
                rows: [], type: symbol(r.blocks[n]), key: s.key, level: l, r,
              });
            }
            if (!['TEXT', 'MTEXT', 'ATTRIB', 'DIMENSION'].includes(r.type)) {
              groups.get(id).rows.push(r);
            }
            continue;
          }
        }
        const order = /(?:^|[-_ ])tread[-_ ](\d{1,3})$/i.exec(r.layer);
        const type = order ? 'tread' : symbol(r.layer);
        const unknown = !type && /家具|家私|(?:^|[-_ .])(?:furn|furniture|ff&e)(?:$|[-_ .])/i.test(r.layer);
        if ((!type && !unknown) || r.ignored || !r.points.length || !r.points.every(([x, z]) => x >= L && x <= R && z >= T && z <= B)) {
          continue;
        }
        const points = r.points.map(([x, z]) => [x + l.shift[0] - s.recipe.origin[0], z + l.shift[1] - s.recipe.origin[1]]);
        if (order) {
          if (numbered.length >= 1000) {
            throw Error('踏步数量超限');
          }
          numbered.push({
            points, order: Number(order[1]), level: l, r, key: s.key,
          }); continue;
        }
        if (unknown) {
          if (trace.furnitureReview.length >= 500 || points.length < 4 || gap(points[0], points.at(-1)) > 0.01) {
            continue;
          }
          const bounds = orientedBounds(points); const box = bounds && rectangle(bounds.corners);
          if (box && Math.min(box.width, box.depth) >= 0.25 && Math.min(box.width, box.depth) <= 1.2 && Math.max(box.width, box.depth) <= 3) {
            const p = bounds.corners; const refs = [diagonals.get(lineKey(p[0], p[2])), diagonals.get(lineKey(p[1], p[3]))];
            if (refs.every(Boolean)) {
              marks.push({
                type: 'case', r, points: p, key: s.key, level: l, refs: [ref(r), ...refs],
              }); continue;
            }
          }
          if (box && Math.min(box.width, box.depth) >= 0.25 && Math.max(box.width, box.depth) <= 6) {
            trace.furnitureReview.push({
              key: s.key, levelId: l.id, ref: ref(r), ...box, outline: bounds.corners,
            });
          }
          continue;
        }
        const mark = {
          type, r, points, key: s.key, level: l,
        };
        if (marks.length >= 1000) {
          throw Error('语义标记超限');
        }
        marks.push(mark);
      }
      for (const parent of groups.values()) {
        for (const group of splitSuite(parent)) {
          const points = group.rows.flatMap((r) => r.points.map(coord));
          const box = orientedBounds(points);
          if (!box || !rectangle(box.corners)) {
            trace.unresolvedSymbols.push({ key: s.key, ref: ref(group.r), reason: '图块轮廓不足或过密' }); continue;
          }
          marks.push({ ...group, points: box.corners, refs: group.rows.map(ref) });
        }
      }
      if (marks.length > 1000) {
        throw Error('语义标记超限');
      }
    }
  }
  const warn = (m, reason) => trace.unresolvedSymbols.push({ key: m.key, ref: ref(m.r), reason });
  function insertLifts() {
    if (lifts.length) {
      const first = lifts[0].box;
      if (lifts.length !== doc.levels.length || doc.levels.length < 2 || new Set(lifts.map((l) => l.m.level.id)).size !== doc.levels.length ||
      Math.min(first.width, first.depth) < 1 || lifts.some((l) => l.box.position.some((v, i) => Math.abs(v - first.position[i]) > 0.02) || Math.abs(l.box.width - first.width) > 0.02 || Math.abs(l.box.depth - first.depth) > 0.02)) {
        lifts.forEach((l) => warn(l.m, '井道未逐层对齐')); return;
      }
      const trial = structuredClone(doc); const copy = { trace: structuredClone(trace.trace) };
      if (!lifts.every(({ m, box }) => cut(trial, copy, m.level, box, m.key, m.r, 'lift'))) {
        lifts.forEach((l) => warn(l.m, '井道与楼板冲突')); return;
      }
      doc.elements = trial.elements; trace.trace = copy.trace;
      trace.lift = {
        x: first.position[0], z: first.position[2], width: first.width - 0.1, depth: first.depth - 0.1, height: 2.3, stops: doc.levels.map((l) => l.elevation),
      };
    }
  }
  const lifts = [];
  let processed = false;
  for (const m of cabinetRuns(marks).sort((a, b) => Number(a.type === 'stairwell') - Number(b.type === 'stairwell'))) {
    const {
      type, r, key, level, points,
    } = m;
    if (type === 'stairwell' && !processed) {
      insertLifts(); processed = true;
    }
    const add = (obj, method, refs = [ref(r)]) => {
      let serial = doc.elements.length; let id = `symbol-${ serial }-${ level.id}`;
      while (trace.trace[id]) {
        id = `symbol-${ ++serial }-${ level.id}`;
      }
      doc.elements.push({ id, levelId: level.id, ...obj }); trace.trace[id] = { key, method, refs }; return id;
    };
    if (type === 'parapet' || type === 'retaining') {
      if (points.length < 2 || points.length > 128 || points.slice(1).some((p, i) => gap(p, points[i]) < 0.1)) {
        warn(m, '墙边界无效'); continue;
      }
      const ground = trace.sources.find((s) => s.floorOrder === 0)?.recipe.levels[0];
      if (type === 'retaining' && (!ground || ground.elevation <= level.elevation)) {
        warn(m, '地下及地面关系未确认'); continue;
      }
      // A repeated retaining segment on the next basement takes over at its own elevation.
      for (let i = 1; i < points.length; i++) {
        const segment = points.slice(i - 1, i + 1);
        const next = type === 'retaining' && marks.filter((n) => n.type === type && n.level.elevation > level.elevation && n.level.elevation < ground.elevation && n.points.some((p, j) => j &&
        ((gap(p, segment[0]) < 0.01 && gap(n.points[j - 1], segment[1]) < 0.01) || (gap(p, segment[1]) < 0.01 && gap(n.points[j - 1], segment[0]) < 0.01)))).sort((a, b) => a.level.elevation - b.level.elevation)[0];
        add({
          kind: 'wall', path: points.slice(i - 1, i + 1).map(([u, v]) => [u, 0, v]), width: 0.18, height: type === 'parapet' ? 1.05 : (next?.level ?? ground).elevation - level.elevation, position: [0, 0, 0], rotation: [0, 0, 0], close: false,
        }, type);
      }
      continue;
    }
    if (['double', 'sliding', 'pocket'].includes(type) && /door|门/i.test(r.layer)) {
      const [a, b] = points; const w = b && gap(a, b);
      if (points.length !== 2 || w < 0.6 || w > 5) {
        warn(m, '门洞需有向单线'); continue;
      }
      const at = (p, q) => [p[0] + 0.045 * (p[0] - q[0]) / w, 0, p[1] + 0.045 * (p[1] - q[1]) / w];
      const wallId = add({
        kind: 'wall', path: [at(a, b), at(b, a)], width: 0.18, height: level.height, position: [0, 0, 0], rotation: [0, 0, 0], close: false,
      }, 'door-surround');
      const id = add({
        kind: 'door', wallId, offset: 0.045, segment: 0, width: w, height: 2.13, sill: 0,
      }, 'door');
      trace.trace[id].motion = type;
      continue;
    }
    let box = rectangle(points);
    if (!box && Object.hasOwn(models, type) && gap(points[0], points.at(-1)) <= 0.002) {
      const envelope = orientedBounds(points);
      const area = Math.abs(points.slice(1).reduce((sum, [x, z], i) => sum + points[i][0] * z - points[i][1] * x, 0)) / 2;
      if (envelope && area >= envelope.area * 0.72 && area <= envelope.area * 1.001) {
        box = rectangle(envelope.corners);
      }
    }
    if (!box || gap(points[0], points.at(-1)) > 0.002) {
      warn(m, '缺少闭合矩形'); continue;
    }
    if (Object.hasOwn(models, type)) {
      if (Math.max(box.width, box.depth) > 8) {
        warn(m, '家具尺寸异常'); continue;
      }
      add({
        ...box, kind: 'furniture', model: type, height: models[type],
      }, 'symbol-furniture', m.refs ?? [ref(r)]); continue;
    }
    if (Math.abs(Math.sin(2 * box.rotation[1])) > 0.001) {
      warn(m, '斜向洞口待核'); continue;
    }
    if (Math.abs(Math.sin(box.rotation[1])) > 0.5) {
      [box.width, box.depth] = [box.depth, box.width];
    }
    const [x,, z] = box.position;
    if (type === 'sunken') {
      const ground = trace.sources.find((s) => s.floorOrder === 0)?.recipe.levels[0];
      const above = doc.levels.filter((l) => l.elevation > level.elevation && l.elevation <= ground?.elevation);
      const trial = structuredClone(doc); const proof = { trace: structuredClone(trace.trace) };
      if (!above.length || !above.every((l) => cut(trial, proof, l, box, key, r, type))) {
        warn(m, '下沉区缺少地面层证据或洞口未完全覆盖'); continue;
      }
      doc.elements = trial.elements; trace.trace = proof.trace;
      (trace.sunken ??= []).push({
        key, ref: ref(r), base: level.id, through: above.map((l) => l.id), box,
      });
      continue;
    }
    if (type === 'stairwell') {
      const lower = doc.levels[doc.levels.findIndex((l) => l.id === level.id) - 1];
      const contours = numbered.filter((t) => t.level.id === lower?.id && t.points.every(([u, v]) => Math.abs(u - x) <= box.width / 2 + 0.002 && Math.abs(v - z) <= box.depth / 2 + 0.002));
      if (contours.length) {
        const steps = flight(contours, level.elevation - lower.elevation);
        const base = doc.elements.find((e) => e.kind === 'slab' && e.levelId === lower.id);
        if (!steps || !base || !cut(doc, trace, level, box, key, r, type)) {
          warn(m, '踏步编号、形状或承载楼板异常'); continue;
        }
        (trace.flights ??= []).push({ levelId: lower.id, to: level.id, steps });
        contours.forEach((c) => c.used = true); continue;
      }
      const runs = (trace.stairs[lower?.id] || []).filter((run) => run.every((t) => [t.a, t.b].every(([u, v]) => Math.abs(u - x) <= box.width / 2 + 0.001 && Math.abs(v - z) <= box.depth / 2 + 0.001)));
      if (!lower || runs.length !== 1) {
        warn(m, '缺唯一的下层踏步'); continue;
      }
      const run = runs[0]; const first = run[0]; const last = run.at(-1);
      const alongX = Math.abs(first.a[0] - first.b[0]) < 0.005;
      const axis = alongX ? 0 : 1; const center = (t) => (t.a[axis] + t.b[axis]) / 2;
      const pitch = Math.abs(center(last) - center(first)) / (run.length - 1);
      const width = Math.min(...run.map((t) => gap(t.a, t.b))); const length = pitch * run.length;
      const rise = (level.elevation - lower.elevation) / run.length;
      if (run.some((t, i) => i && Math.abs(Math.abs(center(t) - center(run[i - 1])) - pitch) > 0.015)) {
        warn(m, '踏步间距不规则，保留逐级证据，暂不拟合直梯'); continue;
      }
      if (rise < 0.1 || rise > 0.23 || width < 0.55 || !run.every((t) => Math.abs(t.a[axis] - t.b[axis]) < 0.005)
     || length > (alongX ? box.width : box.depth) || width > (alongX ? box.depth : box.width)) {
        warn(m, '踏步与洞口或高度不一致'); continue;
      }
      const slab = cut(doc, trace, level, box, key, r, type);
      if (!slab) {
        warn(m, '未找到完整承载楼板'); continue;
      }
      if (slab === true) {
        const steps = run.map((t, i) => {
          const u = -length / 2 + i * pitch; const v = u + pitch;
          const poly = [[u, -width / 2], [v, -width / 2], [v, width / 2], [u, width / 2]].map(([a, b]) => alongX ? [x + a, z + b] : [x + b, z + a]);
          return {
            poly, ref: t.ref, top: (i + 1) * rise, lineDerived: true,
          };
        });
        (trace.flights ??= []).push({ levelId: lower.id, to: level.id, steps });
        trace.assumptions.push('跨板直梯按等距踏步线推算，需核实上下行。');
        continue;
      }
      const stairId = add({
        levelId: lower.id,
        kind: 'stair',
        toLevelId: level.id,
        slabId: slab.id,
        steps: run.length,
        width,
        run: length,
        position: [x - (alongX ? length / 2 : 0), 0, z - (alongX ? 0 : length / 2)],
        rotation: [0, alongX ? 0 : -Math.PI / 2, 0],
        height: level.elevation - lower.elevation,
      }, 'stair');
      trace.trace[stairId].treads = { key: trace.sources.find((s) => s.recipe.levels.some((l) => l.id === lower.id)).key, refs: run.map((t) => t.ref) };
      trace.assumptions.push('直梯按踏步与洞口推断，方向暂沿正坐标轴，需核实上下行。');
    } else if (['courtyard', 'lightwell', 'lift'].includes(type)) {
      if (type === 'lift') {
        lifts.push({ m, box }); continue;
      }
      if (type === 'lightwell') {
        const ground = trace.sources.find((s) => s.floorOrder === 0)?.recipe.levels[0];
        const levels = doc.levels.filter((l) => l.id === level.id || (ground && l.elevation > level.elevation && l.elevation <= ground.elevation));
        const trial = structuredClone(doc); const proof = { trace: structuredClone(trace.trace) };
        const prior = trace.lightwells ?? [];
        const needed = levels.filter((l) => !prior.some((w) => w.through.includes(l.id) && Math.abs(w.box.width - box.width) < 0.002 && Math.abs(w.box.depth - box.depth) < 0.002 && Math.hypot(w.box.position[0] - x, w.box.position[2] - z) < 0.002));
        if (!needed.every((l) => cut(trial, proof, l, box, key, r, type))) {
          warn(m, '采光井跨楼层边界不完整'); continue;
        }
        doc.elements = trial.elements; trace.trace = proof.trace;
        (trace.lightwells ??= []).push({
          key, ref: ref(r), through: levels.map((l) => l.id), box,
        });
        continue;
      }
      if (!cut(doc, trace, level, box, key, r, type)) {
        warn(m, '洞口超出楼板或与既有洞口冲突');
      }
    }
  }
  if (!processed) {
    insertLifts();
  }
  for (const t of numbered) {
    if (!t.used) {
      warn(t, '未配对的踏步轮廓');
    }
  }
  if (marks.length) {
    trace.assumptions.push(`命名图层提供构件类别，家具高度、门运动及轿厢尺寸为展示假设。未解析符号 ${trace.unresolvedSymbols.length} 个。`);
  }
}

// Partition only unambiguous disjoint footprints. Preserve embedded details.
export function splitSuite(parent) {
  const boxes = parent.rows.filter((r) => r.points.length >= 5 && gap(r.points[0], r.points.at(-1)) < 0.005).map((r) => {
    const xs = r.points.map((p) => p[0]); const zs = r.points.map((p) => p[1]);
    return {
      r, x: Math.min(...xs), z: Math.min(...zs), u: Math.max(...xs), v: Math.max(...zs),
    };
  }).filter((b) => Math.min(b.u - b.x, b.v - b.z) >= 0.25);
  if (boxes.length < 2 || boxes.length > 100) {
    return [parent];
  }
  const contains = (b, r) => r.points.every(([x, z]) => x >= b.x - 0.002 && x <= b.u + 0.002 && z >= b.z - 0.002 && z <= b.v + 0.002);
  const outer = boxes.filter((b) => !boxes.some((a) => a !== b && contains(a, b.r)));
  if (outer.length < 2 || outer.some((a) => outer.some((b) => a !== b && Math.min(a.u, b.u) > Math.max(a.x, b.x) + 0.002 && Math.min(a.v, b.v) > Math.max(a.z, b.z) + 0.002))) {
    return [parent];
  }
  const groups = outer.map((b) => ({
    ...parent, r: b.r, rows: [], type: Object.hasOwn(models, symbol(b.r.layer)) ? symbol(b.r.layer) : parent.type,
  }));
  for (const r of parent.rows) {
    const i = outer.findIndex((a) => contains(a, r));
    if (i < 0) {
      return [parent];
    }
    groups[i].rows.push(r);
  }
  return groups;
}
