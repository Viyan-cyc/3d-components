import { cellIndex, lngLat, mercator, normalize, type HeatOptions, type HeatRecord } from './field';

export type HeatDuplicatePolicy = 'error' | 'max' | 'mean';

/** Integer grid indices relative to origin; X east, Y south. Returns WGS84 cell centre. */
export function heatCellCenter(x: number, y: number, options: Partial<HeatOptions> = {}): [number, number] {
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) throw Error('格坐标须为安全整数');
  const o = normalize(options), origin = mercator(...o.origin);
  const step = o.cellSizeMeters / (40075016.68557849 * Math.cos(o.origin[1] * Math.PI / 180));
  const point = lngLat(origin[0] + (x + .5) * step, origin[1] + (y + .5) * step);
  if (!point.every(Number.isFinite) || Math.abs(point[0]) > 180 || Math.abs(point[1]) > 85) throw Error('格中心超出支持的地理范围');
  return point;
}

/** Explicit input conversion. Never changes HeatField's strict setData semantics. */
export function prepareHeatRecords(records: readonly HeatRecord[], options: Partial<HeatOptions> = {}, policy: HeatDuplicatePolicy = 'error') {
  if (!['error', 'max', 'mean'].includes(policy)) throw Error('重复策略须为error/max/mean');
  if (!Array.isArray(records) || records.length > 100000) throw Error('数据需为至多100000条数组');
  const o = normalize(options), origin = mercator(...o.origin);
  const step = o.cellSizeMeters / (40075016.68557849 * Math.cos(o.origin[1] * Math.PI / 180));
  const cells = new Map<string, { x: number; y: number; sum: number; max: number; count: number }>();
  for (const r of records) {
    if (!r || ![r.lng, r.lat].every(Number.isFinite) || Math.abs(r.lng) > 180 || Math.abs(r.lat) > 85 || !Number.isInteger(r.value) || r.value < 0 || r.value > 255) throw Error('记录须为合法经纬度及0–255整数');
    const p = mercator(r.lng, r.lat), x = cellIndex((p[0] - origin[0]) / step), y = cellIndex((p[1] - origin[1]) / step), key = `${x}:${y}`;
    const old = cells.get(key);
    if (old) {
      if (policy === 'error') throw Error('同单元重复数据 ' + key);
      old.sum += r.value; old.max = Math.max(old.max, r.value); old.count++;
    } else cells.set(key, { x, y, sum: r.value, max: r.value, count: 1 });
  }
  return {
    records: Array.from(cells.values(), c => {
      const [lng, lat] = heatCellCenter(c.x, c.y, o);
      return { lng, lat, value: policy === 'mean' ? Math.round(c.sum / c.count) : c.max };
    }),
    inputCount: records.length, cellCount: cells.size, mergedCount: records.length - cells.size, policy,
  };
}


/** Explicit simulation only: one record per grid cell, never fills real business data. */
export function generateHeatRecords(
  bounds: [number, number, number, number],
  valueAt: (lng: number, lat: number, x: number, y: number) => number,
  options: Partial<HeatOptions> = {},
): HeatRecord[] {
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite)
    || bounds[0] >= bounds[2] || bounds[1] >= bounds[3]
    || bounds[0] < -180 || bounds[2] > 180 || bounds[1] < -85 || bounds[3] > 85)
    throw Error('模拟范围须为有效 west/south/east/north');
  if (typeof valueAt !== 'function') throw Error('模拟数据需要数值函数');
  const o = normalize(options), origin = mercator(...o.origin);
  const step = o.cellSizeMeters / (40075016.68557849 * Math.cos(o.origin[1] * Math.PI / 180));
  const nw = mercator(bounds[0], bounds[3]), se = mercator(bounds[2], bounds[1]);
  const x0 = Math.ceil((nw[0] - origin[0]) / step - .5), x1 = Math.floor((se[0] - origin[0]) / step - .5);
  const y0 = Math.ceil((nw[1] - origin[1]) / step - .5), y1 = Math.floor((se[1] - origin[1]) / step - .5);
  const width = Math.max(0, x1 - x0 + 1), height = Math.max(0, y1 - y0 + 1);
  if (width > 2048 || height > 2048 || width * height > 100000) throw Error('模拟范围超限，请缩小范围');
  const records: HeatRecord[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [lng, lat] = lngLat(origin[0] + (x + .5) * step, origin[1] + (y + .5) * step), value = valueAt(lng, lat, x, y);
    if (!Number.isFinite(value)) throw Error('模拟值必须为有限数值');
    records.push({lng, lat, value: Math.round(Math.max(0, Math.min(255, value)))});
  }
  return records;
}
