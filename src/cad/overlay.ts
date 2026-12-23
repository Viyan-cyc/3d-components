import type { Plan2D } from './normalize';

const escapeXml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export function overlay(plan: Plan2D) {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const shape of plan.shapes) {
    for (const [x, z] of shape.points) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, z);
      bottom = Math.max(bottom, z);
    }
  }
  if (!plan.shapes.length) {
    left = 0;
    top = 0;
    right = 1;
    bottom = 1;
  }
  const w = right - left;
  const h = bottom - top;
  const size = Math.max(w, h) || 1;
  const pad = size * 0.1;
  const groups = new Map<string, string[]>();
  for (const item of plan.shapes) {
    const id = [...item.instances, item.handle].join('/');
    const title = `<title>${ escapeXml(`${item.layer } · ${ id}`) }</title>`;
    const [x, z] = item.points[0];
    const body = item.label
      ? `<text stroke="none" fill="currentColor" x="${
        x
      }" y="${
        z
      }" font-size="${
        size / (plan.shapes.length > 500 ? 550 : 35)
      }">${
        title
      }${escapeXml(item.label)
      }</text>`
      : `<polyline points="${ item.points.map((p) => p.join(',')).join(' ') }">${ title }</polyline>`;
    const layer = groups.get(item.layer) ?? [];
    layer.push(item.ignored ? `<g opacity="0.2">${body}</g>` : body);
    groups.set(item.layer, layer);
  }
  const palette = ['#344648', '#b05721', '#007968', '#7758a6', '#91536b'];
  const paths = [...groups]
    .map(([name, items], i) =>
      `<g stroke="${
        palette[i % palette.length]
      }" stroke-width="${
        size * (plan.shapes.length > 500 ? 0.00042 : i ? 0.012 : 0.005)
      }" opacity="${
        '1'
      }"><title>${
        escapeXml(name)
      }</title>${
        items.join('')
      }</g>`)
    .join('');
  const units = plan.scale ? 'm' : '原图单位 · 未标定';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${
      [left - pad, top - pad, w + 2 * pad, h + 2 * pad].join(' ')
    }">` +
    `<g id="original" fill="none">${
      paths
    }</g><g id="issues"><text x="${
      left
    }" y="${
      top - pad / 2
    }" font-size="${
      size / 37
    }" fill="#254541">${
      w.toFixed(3)
    } × ${
      h.toFixed(3)
    } ${
      units
    }</text></g></svg>`
  );
}
