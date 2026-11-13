import type * as GeoJSON from 'geojson';
import type { Map as LibreMap } from 'maplibre-gl';
import { createMapExperience } from './map.js';
import { validatePreset } from './schema.js';
/** Complete reviewed map-experience v1 preset. Colors are sRGB, camera angles degrees;
 * source-specific appearance ranges are checked at runtime, not silently clamped.
 */
export type MapDesignPreset = {
  "formatVersion": 1;
  "design": {
  "theme": 'light' | 'dark';
  "themes": {
  "light": {
  "ground": string;
  "road": string;
  "roadOutline": string;
  "roadOutlineWidth": number;
  "water": string;
  "green": string;
  "greenParkOpacity": number;
  "greenWoodOpacity": number;
  "greenGrassOpacity": number;
  "greenOtherOpacity": number;
  "districts": boolean;
  "placeColor": string;
  "roadMajorColor": string;
  "roadMinorColor": string;
  "roadLabelDensity": number;
  "labelHalo": string;
  "labelSize": number;
  "skyColor": string;
  "road3DDarken": number;
  "building": string;
  "buildingGlow": number;
  "buildingShadeStrength": number;
  "buildingGradient": number;
  "buildingTopLight": number;
  "buildingBottomLight": number;
  "buildingFillLight": number;
  "buildingEdgeShadow": number;
  "lightColor": string;
  "intensity": number;
  "azimuth": number;
  "altitude": number;
  "pearlColor": string;
  "pearlBrightness": number;
  "pearlGlow": number;
  "pearlRoughness": number;
  "pearlFillLight": number;
  "pearlLightMatch": number;
  "shadow": boolean;
  "shadowColor": string;
  "shadowStrength": number;
  "shadowRange": number;
  "shadowSoftness": number;
};
  "dark": {
  "ground": string;
  "road": string;
  "roadOutline": string;
  "roadOutlineWidth": number;
  "water": string;
  "green": string;
  "greenParkOpacity": number;
  "greenWoodOpacity": number;
  "greenGrassOpacity": number;
  "greenOtherOpacity": number;
  "districts": boolean;
  "placeColor": string;
  "roadMajorColor": string;
  "roadMinorColor": string;
  "roadLabelDensity": number;
  "labelHalo": string;
  "labelSize": number;
  "skyColor": string;
  "road3DDarken": number;
  "building": string;
  "buildingGlow": number;
  "buildingShadeStrength": number;
  "buildingGradient": number;
  "buildingTopLight": number;
  "buildingBottomLight": number;
  "buildingFillLight": number;
  "buildingEdgeShadow": number;
  "lightColor": string;
  "intensity": number;
  "azimuth": number;
  "altitude": number;
  "pearlColor": string;
  "pearlBrightness": number;
  "pearlGlow": number;
  "pearlRoughness": number;
  "pearlFillLight": number;
  "pearlLightMatch": number;
  "shadow": boolean;
  "shadowColor": string;
  "shadowStrength": number;
  "shadowRange": number;
  "shadowSoftness": number;
};
};
  "outside": {
  "enabled": boolean;
  "borderEnabled": boolean;
  "themes": {
  "light": {
  "groundColor": string;
  "roadColor": string;
  "roadOutlineColor": string;
  "waterColor": string;
  "greenColor": string;
  "buildingColor": string;
  "placeColor": string;
  "roadMajorColor": string;
  "roadMinorColor": string;
  "labelHaloColor": string;
  "roadOutlineWidth": number;
  "greenOpacity": number;
  "labelOpacity": number;
  "borderColor": string;
  "borderWidth": number;
  "borderOpacity": number;
};
  "dark": {
  "groundColor": string;
  "roadColor": string;
  "roadOutlineColor": string;
  "waterColor": string;
  "greenColor": string;
  "buildingColor": string;
  "placeColor": string;
  "roadMajorColor": string;
  "roadMinorColor": string;
  "labelHaloColor": string;
  "roadOutlineWidth": number;
  "greenOpacity": number;
  "labelOpacity": number;
  "borderColor": string;
  "borderWidth": number;
  "borderOpacity": number;
};
};
};
};
  "project": {
  "styleUrl": string;
  "dataMode": string;
  "landmarks": ('oriental-pearl' | 'halic-surroundings')[];
  "boundary": GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
  "boundaryLabel": string | null;
};
  "view": {
  "center": [number, number];
  "zoom": number;
  "bearing": number;
  "mode": '2d' | '3d';
  "pitch3d": number;
};
  "performance": {
  "maxRoundedBuildings": number;
  "maxShadowParts": number;
  "compositeFramesPerSide": number;
  "maxPixelRatio": number;
};
};
/** Explicit project assets; no landmark bytes or implicit remote fetch is included in the library. */
export interface MapDesignOptions {
  /** Optional cancellation of preparation and resource requests. */ signal?: AbortSignal;
  /** Actual preparation/error status, not design acceptance. */ onStatus?: (status: {kind: string; message: string}) => void;
  /** Required only for the matching explicitly selected landmarks. */ assets?: { pearl?: string; halic?: GeoJSON.FeatureCollection };
}
/** Full map ownership, with synchronous visual updates and host-owned persistence. */
export interface MapDesignHandle {
  /** Actual MapLibre map for host integration. */ map: LibreMap;
  /** Full design replacement. */ updateDesign(design: MapDesignPreset['design']): void;
  /** Camera mode without changing the stored 3D pitch. */ setMode(mode: '2d' | '3d'): void;
  /** Degrees, 0–75. */ setPitch(pitch: number): void;
  /** Serializable snapshot. */ snapshot(): MapDesignPreset;
  /** Restore configured view. */ resetView(): void;
  /** Release owned resources; keep caller's container. */ dispose(): void;
}
/** Strict source-specific schema validation, before map creation. */
export function validateMapDesignPreset(value: unknown): MapDesignPreset { return validatePreset(value); }
/** Full reviewed map presentation. Uses current shared algorithms where equivalent;
 * source-specific landmark/range composition remains explicit.
 * @example
 * const view = await createMapDesign(container, preset, { assets });
 * view.updateDesign({ ...preset.design, theme: 'dark' });
 * view.dispose();
 */
export async function createMapDesign(host: HTMLElement, input: MapDesignPreset, options: MapDesignOptions = {}): Promise<MapDesignHandle> {
  const preset = validateMapDesignPreset(input);
  const root = document.createElement('div');
  root.style.cssText = 'position:relative;width:100%;height:100%'; host.append(root);
  try { return await createMapExperience(root, preset, options); }
  catch (error) { root.remove(); throw error; }
}
