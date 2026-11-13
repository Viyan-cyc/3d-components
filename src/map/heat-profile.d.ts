import type { HeatmapLayerSpecification, ExpressionSpecification } from 'maplibre-gl';
import type { HeatProfileOptions } from './HeatProfileOptions';
export const PROFILE: Readonly<{ version: string; thresholds: readonly number[]; colors: readonly string[] }>;
export function buildColorExpression(options?: HeatProfileOptions): ExpressionSpecification;
export function buildPaint(options?: HeatProfileOptions): HeatmapLayerSpecification['paint'];
export function buildLayer(sourceId: string, options?: HeatProfileOptions): HeatmapLayerSpecification;
export function influenceRadiusCssPx(level: number, options?: HeatProfileOptions): number;
export function surfaceAreaScale(options?: HeatProfileOptions): number;
