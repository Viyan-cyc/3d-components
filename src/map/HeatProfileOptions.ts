export interface HeatProfileOptions {
  colors?: string[];
  opacities?: number[];
  blurMultipliers?: number[];
  thresholds?: number[];
  blankThreshold?: number;
  intensity?: number;
  opacity?: number;
  radiusScale?: number;
  minZoom?: number;
  maxZoom?: number;
  layerId?: string;
  container?: HTMLElement;
  surfaceCssWidth?: number;
  surfaceCssHeight?: number;
  scaleBlurWithSurfaceArea?: boolean;
}
