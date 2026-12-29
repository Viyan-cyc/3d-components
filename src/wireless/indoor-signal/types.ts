export type P = [number, number];
export type HeightBounds = { minY?: number; maxY?: number };
export type Barrier = HeightBounds & { a: P; b: P; gaps: [number, number][] };
export type Zone = HeightBounds & { center: P; radius: number };

import type { SignalField } from './field/SignalField';
export type PointXZ = P;
export interface SignalData {
  rooms: P[][];
  walls: Barrier[];
  zones: Zone[];
  source: P;
}
export interface FieldOptions {
  range: number;
  loss: number;
}
export interface CoverageStyle {
  mode: 'gradient' | 'step';
  duration: number;
  dynamic: boolean;
  particles: boolean;
  opacity: number;
  floorHeight: number;

  /** Signal slice in local metres, independent of the rendered floor. */
  sampleHeight?: number;
}
export interface PropagationStyle {
  height: number;
  speed: number;
  period: number;
  density: number;
  size: number;
}
type Host = { field: SignalField; invalidate?: () => void };
export type CoverageOptions = Host & Partial<CoverageStyle>;
export type PropagationOptions = Host & Partial<PropagationStyle>;
