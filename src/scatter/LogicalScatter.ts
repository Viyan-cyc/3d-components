import { createScatter } from './scatter.js';
import { DEFAULT, validate } from './schema.js';

/** Normalized logical point. No conversion to geographic coordinates is implied. */
export interface LogicalScatterPoint {
  /** Unique stable ID, 1–100 characters. */ id: string;
  /** Logical horizontal position, 0–1. */ x: number;
  /** Logical vertical position, 0–1. */ y: number;
  /** Optional host application label, max 200 characters. */ label?: string;
}
/** CSS sRGB palette. All values are #RRGGBB. */
export interface LogicalScatterColors {
  /** Canvas background. */ canvasColor: string;
  /** Normal marker outline. */ markerStrokeColor: string;
  /** Cluster count text. */ countColor: string;
  /** Cluster count outline. */ countStrokeColor: string;
  /** Selected marker outline. */ selectedStrokeColor: string;
}
/** Version 1 of the reviewed logical scatter preset. Updates are full replacements. */
export interface LogicalScatterPreset {
  /** Supported format, exactly 1. */ formatVersion: 1;
  /** Appearance and logical-grid membership parameters. */
  design: {
    /** Default system; listens for OS changes. */ colorMode: 'system' | 'light' | 'dark';
    /** Default red. */ markerTone: 'red' | 'green' | 'blue' | 'gray';
    /** Empty string uses markerTone; otherwise #RRGGBB. */ customMarkerColors: { light: string; dark: string };
    /** Reviewed light palette. */ lightColors: LogicalScatterColors;
    /** Reviewed dark palette. */ darkColors: LogicalScatterColors;
    /** CSS pixels; default 1.5. */ markerStrokeWidth: number;
    /** CSS pixels, independent of zoom; default 3.4. */ pointRadius: number;
    /** CSS pixels, independent of zoom; default 24. */ clusterPinWidth: number;
    /** Logical grid calibration, default 28; NOT a geographic distance. */ clusterDistance: number;
    /** Minimum members per cluster; default 9. */ minClusterCount: number;
    /** CSS family list, default empty (inherit). */ countFontFamily: string;
    /** CSS pixels; default 16. */ countFontSize: number;
    /** Font weight; default 500. */ countFontWeight: number;
    /** CSS pixels; default 0. */ countStrokeWidth: number;
    /** CSS pixels; default 2. */ selectedStrokeWidth: number;
  };
  /** Explicit data vs seeded demo. Empty data never falls back to demo. */
  project: {
    /** Business default data; demo is explicit opt-in. */ mode: 'data' | 'demo';
    /** Uint32 demo seed. */ seed: number;
    /** Demo count, integer 0–5000. */ count: number;
    /** Business logical points, at most 5000. */ points: LogicalScatterPoint[];
  };
  /** Logical zoom 0–1; default .12, not MapLibre zoom. */ view: { zoom: number };
  /** Device and data budgets. */ performance: {
    /** DPR cap 1–2, default 2. */ maxPixelRatio: number;
    /** Fixed data limit 5000. */ maxPoints: 5000;
  };
}
/** Selection contains stable business IDs. */
export interface LogicalScatterSelection { key: string; count: number; ids: string[] }
/** Optional host callbacks. The host owns persistence and undo history. */
export interface LogicalScatterOptions {
  /** Called on pointer or keyboard selection; null means clear. */ onSelect?: (selection: LogicalScatterSelection | null) => void;
  /** Called on interactive logical zoom. */ onView?: (zoom: number) => void;
}
/** Return a fresh business-empty preset; demo content is never loaded implicitly. */
export function createLogicalScatterPreset(): LogicalScatterPreset {
  const preset = structuredClone(DEFAULT) as LogicalScatterPreset;
  preset.project.mode = 'data'; preset.project.points = [];
  return preset;
}
/** Validate the entire preset before any rendering state is changed; returns a clone. */
export function validateLogicalScatterPreset(value: unknown): LogicalScatterPreset { return validate(value); }
/** Standalone Canvas logical-grid scatter, independent from MapLibre geographic layers.
 * @example
 * const preset = createLogicalScatterPreset();
 * preset.project.points = [{ id: 'site-a', x: .5, y: .5 }];
 * const layer = new LogicalScatter(container, preset);
 * layer.update({ ...layer.snapshot(), view: { zoom: .8 } });
 * layer.dispose();
 */
export class LogicalScatter {
  private runtime: ReturnType<typeof createScatter>;
  private disposed = false;
  /** Focusable accessible canvas, owned by this instance. */
  readonly canvas: HTMLCanvasElement;
  constructor(host: HTMLElement, preset: LogicalScatterPreset = createLogicalScatterPreset(), options: LogicalScatterOptions = {}) {
    this.runtime = createScatter(host, validateLogicalScatterPreset(preset), options);
    this.canvas = this.runtime.canvas;
  }
  private assertLive(): void { if (this.disposed) throw new Error('LogicalScatter is disposed'); }
  /** Full replacement, validated before commit; invalid input preserves the current state. */
  update(preset: LogicalScatterPreset): void { this.assertLive(); this.runtime.update(validateLogicalScatterPreset(preset)); }
  /** Logical zoom 0–1; does not resize marker CSS dimensions. */
  zoom(value: number): void { this.assertLive(); if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error('Logical zoom must be 0–1'); this.runtime.zoom(value); }
  /** Serializable independent clone; save through the host. */
  snapshot(): LogicalScatterPreset { return this.runtime.snapshot(); }
  /** Remove owned canvas, event listeners, observer and pending animation. Idempotent. */
  dispose(): void { if (this.disposed) return; this.disposed = true; this.runtime.dispose(); }
}
