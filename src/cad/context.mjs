// Keep the original identity on every inferred layer. Colours have no universal meaning.
export function classifyInk(rows) {
  const named = rows.some((r) => !r.ignored && /(墙|牆|(?:^|[-_ .])(?:wall[s]?|partition|masonry)(?:$|[-_ .]))/i.test(r.layer));
  const groups = new Map(); const labels = new Map(); const blocks = new Map();
  for (const r of rows) {
    if (r.ignored) {
      continue;
    }
    if (r.label && r.points.length && r.label.length <= 60) {
      const label = r.label.trim();
      if (label && /房|厅|卧|室|厨房|客厅|楼层|层平面|bedroom|kitchen|lounge|floor plan|living room|office/i.test(label)) {
        if (!labels.has(label)) {
          labels.set(label, []);
        }
        labels.get(label).push({ point: r.points[0], handle: r.handle });
      }
    }
    if (r.blocks?.length) {
      blocks.set(r.blocks.at(-1), (blocks.get(r.blocks.at(-1)) || 0) + 1);
    }
    if (r.layer !== '0' || r.instances.length) {
      continue;
    }
    const pen = r.pen || 'default';
    if (!groups.has(pen)) {
      groups.set(pen, {
        pen, length: 0, lines: 0, arcs: 0, axes: [0, 0],
      });
    }
    const g = groups.get(pen);
    if (r.type === 'ARC') {
      g.arcs++;
    }
    if (!['LINE', 'LWPOLYLINE', 'POLYLINE'].includes(r.type)) {
      continue;
    }
    for (let j = 1; j < r.points.length; j++) {
      const [x, y] = r.points[j]; const dx = x - r.points[j - 1][0]; const dy = y - r.points[j - 1][1]; const d = Math.hypot(dx, dy);
      if (d < 1.25 || d > 160) {
        continue;
      }
      g.length += d; g.lines++; g.axes[Number(Math.abs(dx) > Math.abs(dy))]++;
    }
  }
  const ranked = [...groups.values()].filter((g) => g.lines >= 4 && Math.min(...g.axes) >= 2 && g.length >= 10).sort((a, b) => b.length - a.length);
  const main = !named && ranked.length && (!ranked[1] || ranked[0].length > ranked[1].length * 1.5) ? ranked[0] : null;
  const inventory = {
    pens: [...groups.values()], blocks: [...blocks], labels: [...labels], assumedWall: main?.pen,
  };
  const normalized = rows.map((r) => {
    if (!main || r.layer !== '0' || r.ignored || r.instances.length) {
      return r;
    }
    const pen = r.pen || 'default';
    const layer = pen === main.pen && r.type !== 'ARC' ? 'A-WALL' : groups.get(pen)?.arcs ? 'A-WINDOW' : `ink-${ pen}`;
    return { ...r, sourceLayer: r.layer, layer };
  });
  return { rows: normalized, inventory };
}
