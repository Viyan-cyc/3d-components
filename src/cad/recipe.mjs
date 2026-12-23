import { recoverDoors, linkLeaves } from './evidence.mjs';
import {
  segments, treadRuns, doorSwing, wallBands, arcEvidence, glazingRuns,
} from '../../tools/cad/survey.mjs';
import { validateBuilding } from '@a3d/a3d-components/architecture';
const requireValid = (ok, message) => {
  if (!ok) {
    throw Object.assign(Error(`配方无效 · ${ message}`), { code: 'INVALID_RECIPE', ref: 'recipe' });
  }
};
function keys(o, names) {
  requireValid(
    o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => names.includes(k)),
    'fields',
  );
}
const pair = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
export function surveyCandidate(rows, report, recipe, infer = false) {
  keys(recipe, ['version', 'id', 'sourceSha256', 'origin', 'unit', 'layerRoles', 'levels', 'assumptions']);
  requireValid(
    recipe.version === 1 &&
      /^[a-f0-9]{64}$/.test(recipe.sourceSha256) &&
      recipe.sourceSha256 === report.inputSha256,
    'source',
  );
  requireValid(
    report.unit === 'm' && report.metresPerUnit === 1 && recipe.unit === 'm',
    'metric header required',
  );
  requireValid(
    pair(recipe.origin) && typeof recipe.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(recipe.id),
    'origin or id',
  );
  const layers = new Set(rows.map((r) => r.layer));
  keys(recipe.layerRoles, [...layers]);
  requireValid(
    Object.values(recipe.layerRoles).every((r) => ['outline', 'door', 'window', 'stairs', 'outline-polyline'].includes(r)),
    'roles',
  );
  requireValid(
    Array.isArray(recipe.assumptions) &&
      recipe.assumptions.length <= 40 &&
      recipe.assumptions.every((s) => typeof s === 'string' && s.length <= 500),
    'assumptions',
  );
  requireValid(
    Array.isArray(recipe.levels) && recipe.levels.length > 0 && recipe.levels.length <= 12,
    'level count',
  );
  const levelIds = new Set();
  for (const l of recipe.levels) {
    keys(l, ['id', 'name', 'bounds', 'shift', 'height', 'elevation', 'footprints']);
    requireValid(
      typeof l.id === 'string' &&
        /^[A-Za-z0-9_-]{1,32}$/.test(l.id) &&
        !levelIds.has(l.id) &&
        typeof l.name === 'string' &&
        l.name.length <= 80,
      'level id',
    );
    levelIds.add(l.id);
    requireValid(
      pair(l.shift) &&
        Number.isFinite(l.height) &&
        l.height > 2.13 &&
        l.height <= 30 &&
        Number.isFinite(l.elevation) &&
        Math.abs(l.elevation) < 1000,
      'height',
    );
    const b = l.bounds;
    requireValid(
      Array.isArray(b) &&
        b.length === 4 &&
        b.every(Number.isFinite) &&
        b[0] < b[2] &&
        b[1] < b[3] &&
        b[2] - b[0] <= 500 &&
        b[3] - b[1] <= 500,
      'bounds',
    );
    requireValid(
      Array.isArray(l.footprints) && l.footprints.length <= 32 && l.footprints.flat().length <= 256,
      'footprints',
    );
    for (const poly of l.footprints) {
      requireValid(
        Array.isArray(poly) &&
          poly.length >= 3 &&
          poly.every((p) => pair(p) && p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]),
        'floor extent',
      );
    }
  }
  requireValid(rows.length <= 30000 && rows.every((r) => r.points.length <= 10000), 'survey budget');
  const assigned = new Set();
  const levels = [];
  const elements = [];
  const trace = {};
  const counts = {};
  const review = []; const stairs = {};
  const lighting = [];
  const refOf = (r) => [...r.instances, r.handle].join('/');
  const refs = new Set(rows.map(refOf));
  for (const {
    id: levelId,
    name,
    bounds: [x0, z0, x1, z1],
    shift,
    height,
    elevation,
    footprints,
  } of recipe.levels) {
    levels.push({
      id: levelId, name, elevation, height,
    });
    const move = ([x, z]) => [x + shift[0] - recipe.origin[0], z + shift[1] - recipe.origin[1]];
    const p3 = ([x, z]) => [x, 0, z];
    const rot = [0, 0, 0];
    const local = rows
      .filter((r) => !r.ignored && r.points.length && r.points.every(([x, z]) => x >= x0 && x <= x1 && z >= z0 && z <= z1))
      .map((r) => ({
        ref: refOf(r),
        layer: r.layer,
        role: recipe.layerRoles[r.layer],
        curtain: /窗帘|窗簾|(?:^|[-_ .])(?:curtains?|drape)(?:$|[-_ .])/i.test(r.layer) && !/curtain[-_ ]wall/i.test(r.layer),
        type: r.type,
        points: r.points.map(move),
      }));
    for (const r of local) {
      requireValid(!assigned.has(r.ref), 'overlapping source');
      assigned.add(r.ref);
    }
    stairs[levelId] = treadRuns(local.filter((r) => r.role === 'stairs'));
    const outlines = local.filter((r) => r.role === 'outline' || (r.role === 'outline-polyline' && r.type === 'LWPOLYLINE'));
    const faces = [];
    const count = (counts[levelId] = {});
    function emit(item, method, ids) {
      requireValid(elements.length < 5000, 'element budget');
      if (!ids.length || ids.some((id) => !refs.has(id))) {
        throw Error('missing reference');
      }
      const id = `${levelId }-${ item.kind }-${ elements.length}`;
      elements.push({ levelId, id, ...item });
      trace[id] = { method, refs: [...new Set(ids)] };
      count[method] = (count[method] ?? 0) + 1;
      return id;
    }
    const wall = (a, b, width, h, method, ids) =>
      emit(
        {
          kind: 'wall',
          path: [p3(a), p3(b)],
          width,
          height: h,
          position: [0, 0, 0],
          rotation: rot,
          close: false,
        },
        method,
        ids,
      );
    for (const r of outlines) {
      const xs = r.points.map((p) => p[0]);
      const zs = r.points.map((p) => p[1]);
      const lo = Math.min(...xs);
      const hi = Math.max(...xs);
      const bottom = Math.min(...zs);
      const top = Math.max(...zs);
      if (
        r.points.length >= 5 &&
        hi - lo < 0.78 &&
        top - bottom < 0.78 &&
        Math.min(hi - lo, top - bottom) > 0.13 &&
        Math.hypot(...r.points[0].map((x, i) => x - r.points.at(-1)[i])) < 0.05
      ) {
        wall([lo, (bottom + top) / 2], [hi, (bottom + top) / 2], top - bottom, height, 'pier', [r.ref]);
      } else {
        faces.push(r);
      }
    }
    requireValid(outlines.length > 0 && outlines.length <= 4000, 'outline count');
    const bands = wallBands(faces);
    for (const curve of wallCurves(faces, new Set(bands.flatMap((b) => b.refs)))) {
      wall(curve.a, curve.b, 0.15, height, 'faceted-curve', curve.refs);
    }
    for (const l of bands) {
      wall(l.a, l.b, l.width, height, l.method, l.refs);
    }
    function opening(a, b, kind, ids) {
      const w = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (w < 0.36) {
        return;
      }
      const margin = 0.045;
      const extend = (p, q) => p.map((v, i) => v + (margin * (v - q[i])) / w);
      const wallId = wall(extend(a, b), extend(b, a), 0.18, height, `${kind }-surround`, ids);
      return emit(
        {
          kind,
          wallId,
          segment: 0,
          offset: margin,
          width: w,
          sill: kind === 'door' ? 0 : 0.82,
          height: kind === 'door' ? 2.13 : height - 1.16,
        },
        kind,
        ids,
      );
    }
    requireValid(
      local.filter((row) => row.role === 'window').reduce((n, r) => n + r.points.length, 0) <= 4000,
      'window budget',
    );
    const mixed = infer ? recoverDoors(local, bands) : [];
    const hinged = [];
    for (const r of glazingRuns(local.filter((row) => row.role === 'window'))) {
      const id = opening(r.a, r.b, 'window', r.refs);
      if (id && infer) {
        const matches = local.filter((v) => v.curtain && v.points.length > 1 && v.points.every(([x, z]) => {
          const dx = x - r.a[0]; const dz = z - r.a[1]; const u = dx * r.axis[0] + dz * r.axis[1];
          return u >= -0.3 && u <= r.len + 0.3 && Math.abs(dx * r.normal[0] + dz * r.normal[1]) < 0.45;
        }) && Math.hypot(v.points[0][0] - v.points.at(-1)[0], v.points[0][1] - v.points.at(-1)[1]) >= r.len * 0.65);
        if (matches.length) {
          trace[id].curtainRefs = matches.map((v) => v.ref);
        }
      }
    }
    const doors = local.filter((r) => r.role === 'door');
    requireValid(doors.reduce((n, r) => n + r.points.length, 0) <= 20000, 'door budget');
    const leaves = segments(doors.filter((r) => ['LINE', 'LWPOLYLINE', 'POLYLINE'].includes(r.type)), 0.35);
    const arcs = doors.filter((r) => ['ARC', 'ELLIPSE'].includes(r.type));
    requireValid(arcs.length * (leaves.length + bands.length) <= 2000000, 'door comparison budget');
    for (const r of arcs) {
      const arc = arcEvidence(r.points);
      if (!arc) {
        review.push(r.ref);
        continue;
      }
      const score = (p) =>
        Math.min(...bands.flatMap((l) => [l.a, l.b].map((v) => Math.hypot(v[0] - p[0], v[1] - p[1]))));
      const swing = doorSwing(arc, leaves);
      const end = swing?.closed ?? arc.ends.sort((a, b) => score(a) - score(b))[0];
      const id = opening(arc.center, end, 'door', swing ? [r.ref, swing.ref] : [r.ref]);
      if (swing && id) {
        trace[id].swing = swing;
        if (mixed.includes(r.ref)) {
          trace[id].inferredFrom = 'window';
        }
        hinged.push({
          id, swing, center: arc.center, record: trace[id],
        });
      } else {
        review.push(r.ref);
      }
    }
    if (infer) {
      linkLeaves(hinged);
    }
    // Decompose the reviewed footprint into horizontal sections using the native slab primitive.
    for (const polygon of footprints) {
      const poly = polygon.map(move);
      const near = poly.map((p) =>
        outlines
          .map((r) => [r.ref, Math.min(...r.points.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))])
          .sort((a, b) => a[1] - b[1])[0][0]);
      const cuts = [...new Set(poly.map((p) => p[1]))].sort((a, b) => a - b);
      for (let j = 1; j < cuts.length; j++) {
        const lo = cuts[j - 1];
        const hi = cuts[j];
        const n =
            poly.length === 4 && new Set(poly.map((p) => p[0])).size === 2 ? 1 : Math.ceil((hi - lo) / 0.52);
        requireValid(n <= 1000, 'floor limit');
        const depth = (hi - lo) / n;
        for (let k = 0; k < n; k++) {
          const z = lo + (k + 0.5) * depth;
          const xs = [];
          poly.forEach(([x, y], i) => {
            const [u, v] = poly[(i + 1) % poly.length];
            if (y > z !== v > z) {
              xs.push(x + ((u - x) * (z - y)) / (v - y));
            }
          });
          xs.sort((a, b) => a - b);
          for (let t = 0; t < xs.length; t += 2) {
            const width = xs[t + 1] - xs[t];
            if (width > 0.01) {
              emit(
                {
                  kind: 'slab',
                  width,
                  depth,
                  thickness: 0.2,
                  position: [xs[t] + width / 2, 0, z],
                  rotation: rot,
                },
                'inferred-floor',
                near,
              );
            }
          }
        }
      }
    }
  }

  requireValid(refs.size === rows.length && elements.length > 0, 'non-unique references or no elements');
  const candidate = {
    schemaVersion: 1, id: recipe.id, unit: 'm', levels, elements, lighting,
  };
  const valid = validateBuilding(candidate);
  requireValid(valid.ok, 'building constraints');
  const assumptions = [
    '展示假设，非实测。楼层配准、楼板边界、墙厚和开口需核对。',
    ...levels.map((l) => `${l.name } · 假设层高 ${ l.height } m，标高 ${ l.elevation } m`),
    ...recipe.assumptions,
  ];
  return {
    candidate,
    trace: {
      source: report.inputSha256,
      status: 'needs-confirmation',
      stairs,
      counts,
      review,
      trace,
      unassigned: [...refs].filter((r) => !assigned.has(r)),
      assumptions,
    },
  };
}

// Recover tessellated, explicitly labelled wall strokes, never branches or door-sized quarter arcs.
export function wallCurves(rows, used) {
  const edges = rows.filter((r) => !used.has(r.ref) && /^(?:A[-_])?WALLS?$/i.test(r.layer) && r.points.length === 2 && Math.hypot(r.points[1][0] - r.points[0][0], r.points[1][1] - r.points[0][1]) < 0.2);
  const key = (p) => p.map((n) => Math.round(n * 10000)).join('/');
  const graph = new Map(); const seen = new Set(); const out = [];
  for (const r of edges) {
    for (const p of r.points) {
      const k = key(p); if (!graph.has(k)) {
        graph.set(k, []);
      }graph.get(k).push(r);
    }
  }
  for (const [start, links] of graph) {
    if (links.length !== 1 || seen.has(links[0])) {
      continue;
    }
    const pts = []; const refs = []; let turn = 0; let length = 0; let angle; let at = start; let valid = true;
    while (true) {
      const list = graph.get(at);
      if (list.length > 2) {
        valid = false; break;
      }
      const edge = list.find((e) => !seen.has(e)); if (!edge) {
        break;
      }
      seen.add(edge);
      const [a, b] = key(edge.points[0]) === at ? edge.points : [edge.points[1], edge.points[0]];
      const dx = b[0] - a[0]; const dz = b[1] - a[1]; const yaw = Math.atan2(dz, dx);
      if (angle !== undefined) {
        const d = Math.atan2(Math.sin(yaw - angle), Math.cos(yaw - angle));
        if (Math.abs(d) > 0.22 || turn * d < -0.0001) {
          valid = false;
        }
        turn += d;
      }
      if (!pts.length) {
        pts.push(a);
      }
      angle = yaw; length += Math.hypot(dx, dz); pts.push(b); refs.push(edge.ref); at = key(b);
    }
    if (!valid || refs.length < 6 || length < 0.8 || Math.abs(turn) < 0.08 || Math.abs(turn) > 1.25) {
      continue;
    }
    let i = 0;
    for (let j = 1; j < pts.length; j++) {
      if (j !== pts.length - 1 && Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) < 0.32) {
        continue;
      }
      if (j !== pts.length - 1 && Math.hypot(pts[j][0] - pts.at(-1)[0], pts[j][1] - pts.at(-1)[1]) < 0.18) {
        continue;
      }
      out.push({ a: pts[i], b: pts[j], refs: refs.slice(i, j) }); i = j;
    }
  }
  return out;
}
