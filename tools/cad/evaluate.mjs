import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const minus = (p, q) => [p[0] - q[0], p[1] - q[1]];
const offset = (p, u, t) => [p[0] + t * u[0], p[1] + t * u[1]];
const dot = (p, u) => p[0] * u[0] + p[1] * u[1];
const distance = (p, q) => Math.hypot(...minus(p, q));
const normal = ([x, y]) => [-y, x];
function segment([a, b], width) {
  const length = distance(a, b);
  const dir = minus(b, a).map((x) => x / length);
  const n = normal(dir);
  const h = width / 2;
  return {
    a,
    b,
    length,
    dir,
    n,
    width,
    poly: [offset(a, n, h), offset(b, n, h), offset(b, n, -h), offset(a, n, -h)],
  };
}

// Each vertical union length is linear between consecutive polygon vertices and edge crossings.
function union(polys) {
  const xs = new Set();
  const edges = [];
  for (const poly of polys) {
    for (const [i, p] of poly.entries()) {
      xs.add(p[0]);
      const q = poly[(i + 1) % poly.length];
      if (p[0] === q[0]) {
        continue;
      }
      const slope = (q[1] - p[1]) / (q[0] - p[0]);
      const base = p[1] - p[0] * slope;
      const lo = Math.min(p[0], q[0]);
      const hi = Math.max(p[0], q[0]);
      for (const e of edges) {
        const x = (e.base - base) / (slope - e.slope);
        if (x > Math.max(lo, e.lo) && x < Math.min(hi, e.hi)) {
          xs.add(x);
        }
      }
      edges.push({
        lo, hi, slope, base, poly,
      });
    }
  }
  const cuts = [...xs].sort((a, b) => a - b);
  let area = 0;
  for (let i = 1; i < cuts.length; i++) {
    const x = (cuts[i - 1] + cuts[i]) / 2;
    const spans = new Map();
    for (const e of edges) {
      if (e.lo < x && x < e.hi) {
        const y = e.slope * x + e.base;
        const span = spans.get(e.poly) ?? [Infinity, -Infinity];
        spans.set(e.poly, [Math.min(span[0], y), Math.max(span[1], y)]);
      }
    }
    let last = -Infinity;
    for (const [a, b] of [...spans.values()].sort((p, q) => p[0] - q[0])) {
      area += Math.max(0, b - Math.max(a, last)) * (cuts[i] - cuts[i - 1]);
      last = Math.max(b, last);
    }
  }
  return area;
}
function associate(w, targets) {
  const candidates = targets
    .map((t, index) => {
      const project = (p) => dot(minus(p, t.a), t.dir);
      const [a, b] = [project(w.a), project(w.b)].sort((x, y) => x - y);
      const overlap = Math.min(t.length, b) - Math.max(a, 0);
      const lateral = Math.max(...[w.a, w.b].map((p) => Math.abs(dot(minus(p, t.a), t.n))));
      return { index, overlap, lateral };
    })
    .filter((c) => c.lateral <= 0.1 && c.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap || a.lateral - b.lateral);
  return candidates[0]?.index ?? -1;
}
function match(kind, predictions, truth) {
  const actual = predictions.filter((p) => p.kind === kind);
  const expected = truth.filter((t) => t[0] === kind);
  // Unit-capacity residual network: maximum cardinality first, then minimum total centre distance.
  const end = actual.length + expected.length + 1;
  const graph = Array.from({ length: end + 1 }, () => []);
  function edge(a, b, cost) {
    const f = {
      to: b, cost, cap: 1, rev: graph[b].length,
    };
    graph[b].push({
      to: a, cost: -cost, cap: 0, rev: graph[a].length,
    });
    graph[a].push(f);
    return f;
  }
  const pairs = [];
  for (const [i, p] of actual.entries()) {
    edge(0, i + 1, 0);
    for (const [j, [, wall, x, z, width]] of expected.entries()) {
      const d = distance(p.center, [x, z]);
      if (p.wall === wall && d <= 0.1 + 1e-9) {
        pairs.push({
          i, j, d, width, link: edge(i + 1, 1 + actual.length + j, d),
        });
      }
    }
  }
  expected.forEach((_, j) => edge(1 + actual.length + j, end, 0));
  for (;;) {
    const dist = graph.map(() => Infinity);
    const prev = [];
    dist[0] = 0;
    for (let k = 0; k < end; k++) {
      let changed = false;
      graph.forEach((list, a) =>
        list.forEach((e) => {
          if (e.cap && dist[a] + e.cost < dist[e.to] - 1e-12) {
            dist[e.to] = dist[a] + e.cost;
            prev[e.to] = [a, e];
            changed = true;
          }
        }));
      if (!changed) {
        break;
      }
    }
    if (!prev[end]) {
      break;
    }
    for (let b = end; b !== 0;) {
      const [a, e] = prev[b];
      e.cap = 0;
      graph[b][e.rev].cap = 1;
      b = a;
    }
  }
  const hits = pairs.filter((p) => !p.link.cap);
  const ratio = (n) => (n ? hits.length / n : actual.length + expected.length ? 0 : null);
  const precision = ratio(actual.length);
  const recall = ratio(expected.length);
  const missed = expected.filter((_, j) => !hits.some((p) => p.j === j));
  const extra = actual.filter((_, i) => !hits.some((p) => p.i === i)).map((p) => p.id);
  const matches = hits.map(({
    i, j, d, width,
  }) => ({
    id: actual[i].id,
    target: j,
    centerError: d,
    widthError: Math.abs(width - actual[i].width),
  }));
  const pass =
    (precision ?? 1) >= 0.9 &&
    (recall ?? 1) >= 0.9 &&
    hits.every(({ i, width }) => Math.abs(width - actual[i].width) <= Math.max(0.05, 0.01 * width)) &&
    (kind !== 'door' || !missed.length);
  return {
    precision, recall, missed, extra, matches, pass,
  };
}

function score(doc, t) {
  const rows = doc.elements.filter((e) => e.levelId === t.id);
  const targets = t.walls.map((p) => segment(p, t.wallWidth));
  const walls = rows
    .filter((e) => e.kind === 'wall')
    .map((w) => {
      if (w.path.length !== 2 || w.rotation.some(Boolean)) {
        throw Error('Expected normalized single runs');
      }
      const s = segment(
        w.path.map(([x, , z]) => [x + w.position[0], z + w.position[2]]),
        w.width,
      );
      return { ...s, id: w.id, target: associate(s, targets) };
    });
  const expected = targets.map((w) => w.poly);
  const actual = walls.map((w) => w.poly);
  const total = union([...expected, ...actual]);
  const iou = total ? Math.min(1, Math.max(0, (union(expected) + union(actual) - total) / total)) : 0;
  const apertures = rows
    .filter((e) => ['door', 'window'].includes(e.kind))
    .map((e) => {
      const w = walls.find((wall) => wall.id === e.wallId);
      return {
        ...e,
        center: w ? offset(w.a, w.dir, e.offset + e.width / 2) : [Infinity, Infinity],
        wall: w?.target ?? -1,
      };
    });
  const doors = match('door', apertures, t.openings);
  const windows = match('window', apertures, t.openings);
  const dimensions = targets.map((w, i) => {
    const spans = walls
      .filter((p) => p.target === i)
      .map((p) => [p.a, p.b].map((q) => dot(minus(q, w.a), w.dir)).sort((x, y) => x - y))
      .sort((a, b) => a[0] - b[0]);
    let end = 0;
    let length = 0;
    let gap = false;
    for (const [a, b] of spans) {
      if (a > end + 0.001) {
        gap = true;
      }
      length += Math.max(0, b - Math.max(a, end));
      end = Math.max(end, b);
    }
    const error = Math.abs(length - t.dimensions[i]);
    return {
      wall: i,
      length,
      error,
      pass: !gap && end >= w.length - 0.001 && error <= Math.max(0.05, 0.01 * t.dimensions[i]),
    };
  });
  const missingWalls = dimensions.filter((d) => !d.pass).map((d) => d.wall);
  const blocked = apertures
    .filter((o) =>
      o.kind === 'door' &&
        (o.sill !== 0 ||
          walls.some((w) => {
            if (w.id === o.wallId) {
              return false;
            }
            const d = minus(o.center, w.a);
            return Math.abs(dot(d, w.n)) <= w.width / 2 && dot(d, w.dir) >= 0 && dot(d, w.dir) <= w.length;
          })))
    .map((o) => o.id);
  const slabs = rows.filter((e) => e.kind === 'slab');
  const slabOk = t.slab
    ? slabs.length === 1 &&
      slabs.every((s) =>
        [
          s.position[0] - s.width / 2,
          s.position[2] - s.depth / 2,
          s.position[0] + s.width / 2,
          s.position[2] + s.depth / 2,
        ].every((n, i) => Math.abs(n - t.slab[i]) <= 0.001))
    : !slabs.length;
  const maxError = Math.max(
    0,
    ...dimensions.map((d) => d.error),
    ...[...doors.matches, ...windows.matches].flatMap((m) => [m.widthError, m.centerError]),
  );
  const elevationOk = doc.levels.find((l) => l.id === t.id)?.elevation === t.elevation;
  const pass =
    elevationOk &&
    slabOk &&
    iou >= 0.95 &&
    doors.pass &&
    windows.pass &&
    !blocked.length &&
    !missingWalls.length;
  return {
    level: t.id,
    iou,
    doors,
    windows,
    dimensions,
    missingWalls,
    blocked,
    maxError,
    elevationOk,
    slabOk,
    pass,
  };
}
export function evaluate(prediction, truth) {
  const levels = truth.levels.map((t) => score(prediction, t));
  const pass =
    prediction.unit === truth.unit &&
    levels.length === prediction.levels.length &&
    levels.length > 0 &&
    levels.every((l) => l.pass);
  return {
    id: truth.id, pass, levels, maxError: Math.max(0, ...levels.map((l) => l.maxError)),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const load = (p) => JSON.parse(readFileSync(p, 'utf8'));
  const metrics = evaluate(load(process.argv[2]), load(process.argv[3]));
  process.stdout.write(`${JSON.stringify(metrics, null, 2) }\n`);
  if (!metrics.pass) {
    process.exitCode = 1;
  }
}
