import type { Map as LibreMap, GeoJSONSource } from 'maplibre-gl';
import { buildLayer, buildPaint } from './heat-profile.js';
import type { HeatProfileOptions } from './HeatProfileOptions';

export interface MapHeatRecord { id: string; lng: number; lat: number; value: number }
export interface MapHeatOptions extends Omit<HeatProfileOptions, 'container' | 'layerId'> {
  /** Transparent business overlay by default; reference preserves the original full-field profile. */
  displayMode?: 'transparent' | 'reference';
  id: string;
  /** Fixed business scale, never inferred from visible records. */
  valueRange: [number, number];
  beforeId?: string;
  visible?: boolean;
}

/** Explicit legacy blankThreshold values are preserved when no mode was saved. */
export function resolveHeatProfile(options: MapHeatOptions): HeatProfileOptions {
  if (options.displayMode !== undefined && !['transparent', 'reference'].includes(options.displayMode)) throw new Error('Invalid heat displayMode');
  const transparent = options.displayMode === 'transparent' || (options.displayMode === undefined && options.blankThreshold === undefined);
  if (options.blankThreshold !== undefined && !Number.isFinite(options.blankThreshold)) throw new Error('Invalid heat blankThreshold');
  if (transparent && options.blankThreshold !== undefined && options.blankThreshold <= 0.0001) throw new Error('Transparent heat requires blankThreshold > 0.0001');
  return { ...options, blankThreshold: options.blankThreshold ?? (transparent ? 0.02 : 0) };
}

/** Validate before replacing a live layer; includes the complete color expression. */
export function validateHeatOptions(options: MapHeatOptions): void {
  if (!options.id || !Array.isArray(options.valueRange) || options.valueRange.length !== 2
      || !options.valueRange.every(Number.isFinite) || options.valueRange[0] >= options.valueRange[1]) throw new Error('Invalid heat options');
  const min = options.minZoom ?? 3, max = options.maxZoom ?? 20;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max > 24 || min >= max) throw new Error('Invalid heat zoom range');
  buildPaint(resolveHeatProfile(options));
}

export function heatFeatures(records: readonly MapHeatRecord[], range: [number, number]) {
  if (!range.every(Number.isFinite) || range[0] >= range[1]) throw new Error('Invalid heat valueRange');
  const ids = new Set<string>();
  return { type: 'FeatureCollection' as const, features: records.map(row => {
    if (!row.id || ids.has(row.id) || ![row.lng, row.lat, row.value].every(Number.isFinite)
      || Math.abs(row.lng) > 180 || Math.abs(row.lat) > 85.051129 || row.value < 0)
      throw new Error(`Invalid heat record: ${row.id}`);
    ids.add(row.id);
    return { type: 'Feature' as const, id: row.id,
      geometry: { type: 'Point' as const, coordinates: [row.lng, row.lat] },
      properties: { id: row.id, traffic: Math.max(0, Math.min(1, (row.value - range[0]) / (range[1] - range[0]))), radiusFactor: 1 } };
  }) };
}

/**
 * Native single heat surface. No fetching, demo fallback, Vue or private animation loop.
 * @example
 * const heat = new MapHeatLayer(map, { id: 'traffic', valueRange: [0, 100] });
 * heat.setData([{ id: 'sensor_1', lng: 114.06, lat: 22.54, value: 45 }]);
 * // Before removing the host map:
 * heat.dispose();
 */
export class MapHeatLayer {
  private map: LibreMap;
  private options: MapHeatOptions;
  private records: MapHeatRecord[] = [];
  private disposed = false;
  private sourceId: string;
  constructor(map: LibreMap, options: MapHeatOptions, records: readonly MapHeatRecord[] = []) {
    this.map = map;
    this.options = structuredClone(options);
    this.sourceId = `${options.id}:source`;
    if (!options.id || map.getLayer(options.id) || map.getSource(this.sourceId)) throw new Error('Heat id already used or empty');
    validateHeatOptions(options);
    if (options.beforeId && !map.getLayer(options.beforeId)) throw new Error('Unknown heat beforeId');
    heatFeatures(records, options.valueRange);
    this.records = structuredClone([...records]);
    try { this.install(); } catch (error) { this.dispose(); throw error; }
    map.on('style.load', this.install);
    map.on('resize', this.repaint);
  }
  private install = () => {
    if (this.disposed) return;
    const { map, options } = this;
    if (!map.getSource(this.sourceId)) map.addSource(this.sourceId, { type: 'geojson', data: heatFeatures(this.records, options.valueRange) });
    // Vector maps permit insertion before boundaries and labels. Explicit beforeId wins.
    const before = options.beforeId ?? map.getStyle().layers?.find(layer => layer.type === 'symbol' || /boundary|admin/.test(layer.id))?.id;
    if (!map.getLayer(options.id)) map.addLayer(buildLayer(this.sourceId, { ...resolveHeatProfile(options), layerId: options.id, container: map.getContainer() }), before);
    if (!map.getLayer(options.id)) throw new Error('Heat layer creation failed');
    this.repaint();
  };
  private repaint = () => {
    if (this.disposed || !this.map.getLayer(this.options.id)) return;
    const paint = buildPaint({ ...resolveHeatProfile(this.options), container: this.map.getContainer() })!;
    for (const [key, value] of Object.entries(paint)) this.map.setPaintProperty(this.options.id, key, value);
    this.map.setLayoutProperty(this.options.id, 'visibility', this.options.visible === false || !this.records.length ? 'none' : 'visible');
    this.map.triggerRepaint();
  };
  setData(records: readonly MapHeatRecord[]): void {
    this.assertActive();
    const data = heatFeatures(records, this.options.valueRange);
    this.records = structuredClone([...records]);
    (this.map.getSource(this.sourceId) as GeoJSONSource | undefined)?.setData(data);
    this.repaint();
  }
  setOptions(patch: Partial<Omit<MapHeatOptions, 'id' | 'beforeId'>>): void {
    this.assertActive();
    const next = { ...this.options, ...structuredClone(patch) };
    validateHeatOptions(next);
    const data = heatFeatures(this.records, next.valueRange);
    this.options = next;
    (this.map.getSource(this.sourceId) as GeoJSONSource | undefined)?.setData(data);
    this.map.setLayerZoomRange(next.id, next.minZoom ?? 3, next.maxZoom ?? 20);
    this.repaint();
  }
  private assertActive() { if (this.disposed) throw new Error('Heat layer disposed'); }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.map.off('style.load', this.install);
    this.map.off('resize', this.repaint);
    if (this.map.getLayer(this.options.id)) this.map.removeLayer(this.options.id);
    if (this.map.getSource(this.sourceId)) this.map.removeSource(this.sourceId);
    this.records = [];
  }
}
