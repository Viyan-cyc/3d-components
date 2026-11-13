import type { Map as LibreMap, MapMouseEvent } from 'maplibre-gl';

export interface MapScatterRecord { id: string; lng: number; lat: number; properties?: Record<string, unknown> }
export interface ScatterMarker { key: string; ids: string[]; lng: number; lat: number }
export interface MapScatterOptions {
  theme?: 'light' | 'dark';
  tone?: 'red' | 'green' | 'blue' | 'gray';
  color?: string;
  visible?: boolean;
  pointRadius?: number;
  clusterPinWidth?: number;
  clusterDistance?: number;
  minClusterCount?: number;
  /** MapLibre zoom, not normalized demo zoom or Three camera distance. */
  maxClusterZoom?: number;
  strokeColor?: string;
  strokeWidth?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  textColor?: string;
  onSelect?: (marker: ScatterMarker) => void;
}
const COLORS = { light: { red: '#E12128', green: '#09AA71', blue: '#2070F3', gray: '#939393' },
  dark: { red: '#E7434A', green: '#36C18D', blue: '#2070F3', gray: '#AEAEAE' } };
export function resolveScatterColor(options: MapScatterOptions = {}): string {
  return options.color ?? COLORS[options.theme ?? 'light'][options.tone ?? 'red'];
}
// Exact map-scatter/assets/cluster-pin.svg outline (24 x 29).
const PIN = 'M12 0C18.6274 0 24 5.37258 24 12C24 17.2034 20.6873 21.6305 16.0565 23.2938C15.8452 23.3697 15.6608 23.5078 15.5363 23.6946L12.832 27.7518C12.4362 28.3456 11.5637 28.3456 11.1679 27.7519L8.46267 23.6945C8.33819 23.5078 8.15383 23.3697 7.94265 23.2938C3.31227 21.6303 0 17.2031 0 12C0 5.37258 5.37258 0 12 0Z';

function validateStyle(options: MapScatterOptions) {
  for (const key of ['pointRadius', 'clusterPinWidth', 'fontSize', 'fontWeight', 'clusterDistance'] as const)
    if (options[key] !== undefined && (!Number.isFinite(options[key]) || options[key]! <= 0)) throw new Error(`Invalid scatter ${key}`);
  if (options.strokeWidth !== undefined && (!Number.isFinite(options.strokeWidth) || options.strokeWidth < 0)) throw new Error('Invalid scatter strokeWidth');
  if (options.maxClusterZoom !== undefined && (!Number.isInteger(options.maxClusterZoom) || options.maxClusterZoom < 0 || options.maxClusterZoom > 24)) throw new Error('Invalid scatter maxClusterZoom');
  if (options.theme !== undefined && !['light', 'dark'].includes(options.theme)) throw new Error('Invalid scatter theme');
  if (options.tone !== undefined && !Object.hasOwn(COLORS.light, options.tone)) throw new Error('Invalid scatter tone');
}

export type ScatterProjection = (point: { lng: number; lat: number }) => { x: number; y: number };

// Spatial buckets accelerate neighbor lookup; bucket edges are never cluster boundaries.
function connectedGroups(points: { x: number; y: number }[], cell: number, overlaps: (a: number, b: number) => boolean): number[][] {
  const parent = points.map((_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const buckets = new Map<string, number[]>();
  points.forEach((p, i) => {
    const x = Math.floor(p.x / cell), y = Math.floor(p.y / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of buckets.get(`${x + dx}:${y + dy}`) ?? []) {
        if (overlaps(i, j)) parent[find(i)] = find(j);
      }
    }
    const key = `${x}:${y}`, bucket = buckets.get(key);
    if (bucket) bucket.push(i); else buckets.set(key, [i]);
  });
  const groups = new Map<number, number[]>();
  points.forEach((_, i) => { const root = find(i), group = groups.get(root); if (group) group.push(i); else groups.set(root, [i]); });
  return [...groups.values()];
}
function combine(markers: ScatterMarker[]): ScatterMarker {
  const ids = markers.flatMap(marker => marker.ids).sort();
  return { key: `cluster:${ids[0]}:${ids.length}`, ids,
    lng: markers.reduce((sum, m) => sum + m.lng * m.ids.length, 0) / ids.length,
    lat: markers.reduce((sum, m) => sum + m.lat * m.ids.length, 0) / ids.length };
}

/** Neighbor-connected clustering, recomputed at navigation end, never on every frame. */
export function clusterScatter(records: readonly MapScatterRecord[], zoom: number, options: MapScatterOptions = {}, projection?: ScatterProjection): ScatterMarker[] {
  validateStyle(options);
  const distance = options.clusterDistance ?? 28, minimum = options.minClusterCount ?? 9;
  if (!Number.isFinite(zoom) || !Number.isFinite(distance) || distance <= 0 || !Number.isInteger(minimum) || minimum < 2)
    throw new Error('Invalid scatter clustering options');
  const ids = new Set<string>();
  const singles = [...records].sort((a, b) => a.id.localeCompare(b.id)).map(row => {
    if (!row.id || ids.has(row.id) || !Number.isFinite(row.lng) || !Number.isFinite(row.lat)
      || Math.abs(row.lng) > 180 || Math.abs(row.lat) > 85.051129) throw new Error(`Invalid scatter record: ${row.id}`);
    ids.add(row.id);
    return { key: `point:${row.id}`, ids: [row.id], lng: row.lng, lat: row.lat };
  });
  if (zoom >= (options.maxClusterZoom ?? 17)) return singles;
  const worldSize = 512 * 2 ** Math.floor(zoom);
  const project = projection ?? ((row: { lng: number; lat: number }) => {
    const sin = Math.sin(row.lat * Math.PI / 180);
    return { x: (row.lng + 180) / 360 * worldSize, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize };
  });
  const points = singles.map(project);
  if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error('Invalid scatter projection');
  const stageFactor = projection ? 2 ** (Math.floor(zoom) - zoom) : 1;
  const stage = points.map(p => ({ x: p.x * stageFactor, y: p.y * stageFactor }));
  let markers = connectedGroups(stage, distance, (a, b) => Math.hypot(stage[a].x - stage[b].x, stage[a].y - stage[b].y) <= distance)
    .flatMap(group => group.length >= minimum ? [combine(group.map(i => singles[i]))] : group.map(i => singles[i]));
  // Merge overlapping cluster footprints, including nearby single points. Recompute
  // weighted geographic centroids each round; never displace a marker to fake space.
  const padding = Math.max(options.strokeWidth ?? 1.5, 2) + 2;
  const pin = options.clusterPinWidth ?? 24, point = options.pointRadius ?? 3.4;
  while (markers.length > 1) {
    const screen = markers.map(project);
    const boxes = markers.map(m => m.ids.length > 1
      ? { half: pin / 2 + padding, bottom: pin * 17 / 24 + padding }
      : { half: point + padding, bottom: point + padding });
    const cell = Math.max(pin * 29 / 24 + 2 * padding, 2 * (point + padding));
    const groups = connectedGroups(screen, cell, (a, b) => {
      if (markers[a].ids.length === 1 && markers[b].ids.length === 1) return false;
      return Math.abs(screen[a].x - screen[b].x) < boxes[a].half + boxes[b].half
        && screen[a].y - boxes[a].half < screen[b].y + boxes[b].bottom
        && screen[b].y - boxes[b].half < screen[a].y + boxes[a].bottom;
    });
    if (groups.length === markers.length) break;
    markers = groups.map(group => group.length === 1 ? markers[group[0]] : combine(group.map(i => markers[i])));
  }
  return markers;
}

/**
 * One transparent canvas, driven by the host's render events; sizes are CSS pixels.
 * @example
 * const scatter = new MapScatterLayer(map, { theme: 'light', onSelect: marker => console.log(marker.ids) });
 * scatter.setData([{ id: 'device_1', lng: 114.06, lat: 22.54 }]);
 * scatter.setOptions({ visible: false });
 * scatter.dispose();
 */
export class MapScatterLayer {
  private map: LibreMap;
  private canvas: HTMLCanvasElement;
  private context: CanvasRenderingContext2D;
  private path = new Path2D(PIN);
  private options: MapScatterOptions;
  private records: MapScatterRecord[] = [];
  private markers: ScatterMarker[] = [];
  private hits: { marker: ScatterMarker; x: number; y: number; radius: number }[] = [];
  private selected: string | undefined;
  private disposed = false;
  constructor(map: LibreMap, options: MapScatterOptions = {}, records: readonly MapScatterRecord[] = []) {
    this.map = map;
    this.options = { ...options };
    this.markers = clusterScatter(records, map.getZoom(), options, p => map.project([p.lng, p.lat]));
    this.records = structuredClone([...records]);
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    this.canvas.setAttribute('aria-hidden', 'true');
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Scatter Canvas2D unavailable');
    this.context = context;
    map.getCanvasContainer().appendChild(this.canvas);
    map.on('render', this.draw);
    map.on('moveend', this.recluster);
    map.on('resize', this.recluster);
    map.on('click', this.click);
    // No private timer / animation: also respects reduced-motion preferences.
    void document.fonts?.ready.then(() => { if (!this.disposed) map.triggerRepaint(); });
    map.triggerRepaint();
  }
  private recluster = () => {
    if (this.disposed) return;
    this.markers = clusterScatter(this.records, this.map.getZoom(), this.options, p => this.map.project([p.lng, p.lat]));
    this.map.triggerRepaint();
  };
  private draw = () => {
    if (this.disposed) return;
    const { map, canvas, context: ctx, options: o } = this;
    const rect = map.getCanvas().getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = map.getPixelRatio();
    const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    this.hits = [];
    if (o.visible === false) return;
    const fill = resolveScatterColor(o);
    const family = o.fontFamily ?? getComputedStyle(canvas).fontFamily;
    for (const marker of this.markers) {
      const p = map.project([marker.lng, marker.lat]);
      const cluster = marker.ids.length > 1;
      const radius = cluster ? (o.clusterPinWidth ?? 24) / 2 : (o.pointRadius ?? 3.4);
      if (p.x < -radius || p.x > rect.width + radius || p.y < -radius * 2 || p.y > rect.height + radius) continue;
      ctx.save(); ctx.translate(p.x, p.y);
      ctx.fillStyle = fill;
      ctx.strokeStyle = marker.ids.includes(this.selected ?? '') ? '#17372a' : o.strokeColor ?? (o.theme === 'dark' ? '#2A2A2A' : '#ffffff');
      ctx.lineWidth = marker.ids.includes(this.selected ?? '') ? 2 : o.strokeWidth ?? 1.5;
      if (cluster) {
        ctx.save(); const factor = radius / 12; ctx.scale(factor, factor); ctx.translate(-12, -12);
        ctx.lineWidth /= factor; ctx.fill(this.path); ctx.stroke(this.path); ctx.restore();
        ctx.fillStyle = o.textColor ?? '#ffffff';
        ctx.font = `${o.fontWeight ?? 500} ${(o.fontSize ?? 16) * (marker.ids.length >= 100 ? 0.82 : 1)}px ${family}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(marker.ids.length), 0, 0.5);
      } else { ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.restore();
      this.hits.push({ marker, x: p.x, y: p.y, radius: Math.max(8, radius) });
    }
  };
  private click = (event: MapMouseEvent) => {
    if (this.disposed || this.options.visible === false) return;
    const hit = [...this.hits].reverse().find(item => Math.hypot(item.x - event.point.x, item.y - event.point.y) <= item.radius);
    if (hit) { this.select(hit.marker.ids[0]); this.options.onSelect?.(structuredClone(hit.marker)); }
  };
  select(id?: string): void { this.assertActive(); this.selected = id; this.map.triggerRepaint(); }
  setData(records: readonly MapScatterRecord[]): void {
    this.assertActive();
    const markers = clusterScatter(records, this.map.getZoom(), this.options, p => this.map.project([p.lng, p.lat]));
    this.records = structuredClone([...records]); this.markers = markers;
    if (!records.some(row => row.id === this.selected)) this.selected = undefined;
    this.map.triggerRepaint();
  }
  setOptions(patch: MapScatterOptions): void {
    this.assertActive();
    const next = { ...this.options, ...patch };
    validateStyle(next);
    const membershipChanged = ['clusterDistance', 'minClusterCount', 'maxClusterZoom', 'clusterPinWidth', 'pointRadius', 'strokeWidth'].some(key => key in patch);
    const markers = membershipChanged ? clusterScatter(this.records, this.map.getZoom(), next, p => this.map.project([p.lng, p.lat])) : this.markers;
    this.options = next; this.markers = markers; this.map.triggerRepaint();
  }
  private assertActive() { if (this.disposed) throw new Error('Scatter layer disposed'); }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.map.off('render', this.draw); this.map.off('moveend', this.recluster); this.map.off('resize', this.recluster); this.map.off('click', this.click);
    this.canvas.remove(); this.records = []; this.markers = []; this.hits = [];
  }
}
