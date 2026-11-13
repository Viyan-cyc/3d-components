import type { LogicalScatterPreset, LogicalScatterOptions } from './LogicalScatter';
export function createScatter(host: HTMLElement, input: LogicalScatterPreset, options?: LogicalScatterOptions): {
 canvas: HTMLCanvasElement; update(value: LogicalScatterPreset): void; zoom(value: number): void;
 snapshot(): LogicalScatterPreset; dispose(): void;
};
