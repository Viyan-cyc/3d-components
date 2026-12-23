/** Metric model-space evidence for review. No inferred geometry constitutes approval. */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const at = (a, v, t) => [a[0] + t * v[0], a[1] + t * v[1]];
export function arcEvidence(points) {
  if (points.length < 3) {
    return null;
  }
  const a = points[0];
  const b = points[Math.floor(points.length / 2)];
  const c = points.at(-1);
  const u = sub(b, a);
  const v = sub(c, a);
  const d = 2 * (u[0] * v[1] - v[0] * u[1]);
  if (Math.abs(d) < 1e-8) {
    return null;
  }
  const center = at(
    a,
    [(dot(u, u) * v[1] - dot(v, v) * u[1]) / d, (dot(v, v) * u[0] - dot(u, u) * v[0]) / d],
    1,
  );
  const radius = dist(a, center);
  if (radius < 0.45 || radius > 2.5 || points.some((p) => Math.abs(dist(p, center) - radius) > 0.005)) {
    return null;
  }
  return {
    center, radius, ends: [a, c], sense: Math.sign(d),
  };
}
export function segments(rows, minLength) {
  const result = [];
  for (const { ref, points } of rows) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const len = dist(a, b);
      if (len < minLength) {
        continue;
      }
      const axis = sub(b, a).map((n) => n / len);
      result.push({
        a, b, len, axis, normal: [-axis[1], axis[0]], ref, segment: i - 1,
      });
    }
  }
  return result.sort((a, b) => b.len - a.len);
}
// Match opposite faces only where projections overlap. Preserve unpaired spans.
export function wallBands(rows, { minimum = 0.095, maximum = 0.68, fallback = 0.15 } = {}) {
  const lines = segments(rows, 0.31);
  if (lines.length > 6000) {
    throw RangeError('wall segment review limit');
  }
  // Keep original pair order but compare only segments with overlapping padded bounds.
  const cells = new Map();
  let remaining = 120000;
  function bins({ a, b }, pad) {
    const result = [];
    for (let x = Math.floor((Math.min(a[0], b[0]) - pad) / 3); x <= Math.floor((Math.max(a[0], b[0]) + pad) / 3); x++) {
      for (let y = Math.floor((Math.min(a[1], b[1]) - pad) / 3); y <= Math.floor((Math.max(a[1], b[1]) + pad) / 3); y++) {
        if (--remaining < 0) {
          throw RangeError('wall segment review limit');
        }
        result.push(`${x},${y}`);
      }
    }
    return result;
  }
  if (lines.length > 1000) {
    lines.forEach((l, i) => {
      for (const k of bins(l, 0)) {
        if (!cells.has(k)) {
          cells.set(k, []);
        }
        cells.get(k).push(i);
      }
    });
  }
  let comparisons = 0;
  function nearby(l, i) {
    if (!cells.size) {
      return Array.from({ length: lines.length - i - 1 }, (_, n) => n + i + 1);
    }
    const ids = new Set();
    for (const key of bins(l, maximum + 0.1)) {
      for (const j of cells.get(key) ?? []) {
        if (++comparisons > 3000000) {
          throw RangeError('wall segment review limit');
        }
        if (j > i) {
          ids.add(j);
        }
      }
    }
    return [...ids].sort((a, b) => a - b);
  }
  const used = lines.map(() => []);
  const bands = [];
  const free = (i, t) => !used[i].some(([a, b]) => a <= t && b >= t);
  const mark = (i, x, y) => used[i].push([Math.min(x, y), Math.max(x, y)]);
  for (const [i, l] of lines.entries()) {
    const {
      a, axis, normal, len,
    } = l;
    const hits = [];
    for (const j of nearby(l, i)) {
      const r = lines[j];
      const cos = dot(axis, r.axis);
      if (Math.abs(cos) < 0.998) {
        continue;
      }
      const start = dot(sub(r.a, a), axis);
      const end = start + cos * r.len;
      const lo = Math.max(0, Math.min(start, end));
      const hi = Math.min(len, Math.max(start, end));
      if (hi - lo < 0.28) {
        continue;
      }
      const distance = (t) => dot(sub(at(r.a, r.axis, (t - start) / cos), a), normal);
      const gap = distance((lo + hi) / 2);
      if (Math.abs(gap) < minimum || Math.abs(gap) > maximum || Math.abs(distance(lo) - distance(hi)) > 0.09) {
        continue;
      }
      hits.push({
        j, lo, hi, gap, start, cos,
      });
    }
    for (const {
      j, lo, hi, gap, start, cos,
    } of hits.sort((x, y) => Math.abs(x.gap) - Math.abs(y.gap))) {
      const cuts = [lo, hi, ...used[i].flat(), ...used[j].flat().map((t) => start + t * cos)]
        .filter((t) => t >= lo && t <= hi)
        .sort((x, y) => x - y);
      for (let k = 1; k < cuts.length; k++) {
        const x = cuts[k - 1];
        const y = cuts[k];
        const mid = (x + y) / 2;
        if (y - x < 0.18 || !free(i, mid) || !free(j, (mid - start) / cos)) {
          continue;
        }
        mark(i, x, y);
        mark(j, (x - start) / cos, (y - start) / cos);
        const p = at(a, normal, gap / 2);
        bands.push({
          a: at(p, axis, x),
          b: at(p, axis, y),
          width: Math.abs(gap),
          refs: [l.ref, lines[j].ref],
          method: 'paired',
        });
      }
    }
    let x = 0;
    for (const [u, v] of [...used[i], [len, len]].sort((first, b) => first[0] - b[0])) {
      if (u - x > 0.31) {
        bands.push({
          a: at(a, axis, x),
          b: at(a, axis, u),
          width: fallback,
          refs: [l.ref],
          method: 'single',
        });
      }
      x = Math.max(x, v);
    }
  }
  return bands;
}
export function glazingRuns(rows) {
  const runs = [];
  for (const l of segments(rows, 0.38)) {
    const r = runs.find((rLocal) =>
      Math.abs(dot(l.axis, rLocal.axis)) > 0.996 &&
        Math.abs(dot(sub(l.a, rLocal.a), rLocal.normal)) < 0.23 &&
        Math.max(dot(sub(l.a, rLocal.a), rLocal.axis), dot(sub(l.b, rLocal.a), rLocal.axis)) >= -0.045 &&
        Math.min(dot(sub(l.a, rLocal.a), rLocal.axis), dot(sub(l.b, rLocal.a), rLocal.axis)) <= rLocal.len + 0.045);
    if (!r) {
      runs.push({ ...l, refs: [l.ref] });
      continue;
    }
    const x = [l.a, l.b].map((p) => dot(sub(p, r.a), r.axis));
    r.b = at(r.a, r.axis, Math.max(r.len, ...x));
    r.a = at(r.a, r.axis, Math.min(0, ...x));
    r.len = dist(r.a, r.b);
    r.refs.push(l.ref);
  }
  return runs;
}

export function treadRuns(rows) {
  const lines = segments(rows, 0.55).filter((l) => l.len <= 2.5);
  if (lines.length > 1000) {
    throw RangeError('tread segment review limit');
  }
  const unused = new Set(lines);
  const runs = [];
  for (const first of lines) {
    if (!unused.delete(first)) {
      continue;
    }
    const run = [first];
    const mid = (l) => at(l.a, l.axis, l.len / 2);
    for (const direction of [-1, 1]) {
      let current = first; let pitch;
      while (current) {
        let next; let best = Infinity;
        for (const l of unused) {
          if (Math.abs(dot(first.axis, l.axis)) < 0.999 || Math.abs(l.len - first.len) > 0.1) {
            continue;
          }
          const delta = sub(mid(l), mid(current)); const step = direction * dot(delta, first.normal);
          if (step < 0.14 || step > 0.4 || Math.abs(dot(delta, first.axis)) > 0.08 || step >= best) {
            continue;
          }
          if (pitch && Math.abs(step - pitch) > 0.045) {
            continue;
          }
          next = l; best = step;
        }
        if (!next) {
          break;
        }
        pitch ??= best;
        unused.delete(next);
        if (direction < 0) {
          run.unshift(next);
        } else {
          run.push(next);
        }
        current = next;
      }
    }
    if (run.length >= 4 && new Set(run.map((l) => l.ref)).size >= 4) {
      runs.push(run.map(({ a, b, ref }) => ({ a, b, ref })));
    }
  }
  return runs;
}

export function doorSwing(arc, leaves) {
  const [a, b] = arc.ends;
  const radial = (p) => leaves.find((l) => [[l.a, l.b], [l.b, l.a]].some(([u, v]) => dist(u, arc.center) < 0.09 && dist(v, p) < 0.09));
  const start = radial(a); const end = radial(b);
  if (Boolean(start) === Boolean(end)) {
    return null;
  }
  const closed = start ? b : a; const opened = start ? a : b;
  const u = sub(closed, arc.center); const v = sub(opened, arc.center);
  const angle = Math.atan2(u[1] * v[0] - u[0] * v[1], dot(u, v));
  if (Math.abs(angle) < 0.35 || Math.abs(angle) > 2.8 || Math.sign(angle) !== (start ? arc.sense : -arc.sense)) {
    return null;
  }
  return {
    closed, opened, angle, ref: (start || end).ref,
  };
}
