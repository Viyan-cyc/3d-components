// Derive a local metric hypothesis from an explicitly labelled 1 m survey grid.
// Does not modify header units or imply any vertical calibration.
export function gridScale(rows, report, layer) {
  if (report.unit != null || report.metresPerUnit != null || !/\b1\s*m\b/i.test(layer.replaceAll('_', ' '))) {
    throw Error('Expected a labelled metre grid on an unscaled drawing');
  }
  const grid = rows.filter((r) => !r.ignored && r.layer === layer);
  if (grid.length < 10) {
    throw Error('Insufficient grid evidence');
  }
  let maxError = 0;
  const cells = new Set();
  for (const row of grid) {
    if (!['LINE', 'LWPOLYLINE'].includes(row.type) || row.points.length < 2) {
      throw Error('Missing grid edge');
    }
    const [[a, b], [x, y]] = row.points;
    const delta = Math.abs(Math.hypot(x - a, y - b) - 1);
    if (!Number.isFinite(delta) || delta > 0.001) {
      throw Error('Inconsistent grid scale');
    }
    cells.add([a.toFixed(3), b.toFixed(3)].join(','));
    maxError = Math.max(delta, maxError);
  }
  if (cells.size < 10) {
    throw Error('Repeated grid location');
  }
  return {
    origin: 'inferred', layer, edges: grid.length, distinct: cells.size, maxError, metresPerUnit: 1, source: report.inputSha256,
  };
}
