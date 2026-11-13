export { MapRuntime, localToMercator, type MapRuntimeOptions, type MapFrameTarget } from './MapRuntime';
export { MapHeatLayer, heatFeatures, resolveHeatProfile, validateHeatOptions, type MapHeatOptions, type MapHeatRecord } from './MapHeatLayer';
export { MapScatterLayer, clusterScatter, resolveScatterColor, type MapScatterOptions, type MapScatterRecord, type ScatterMarker } from './MapScatterLayer';
export { MapPresentation, validateLayerMapping, validatePresentationState, type MapPresentationOptions, type MapPresentationState, type MapLayerRule, type MapSurfaceDescriptor, type MapSurfaceId, type MapSurfaceOverride } from './MapPresentation';

export { MapSurfaceParticleScan, type MapSurfaceScanOptions, type ScanStats } from './MapSurfaceParticleScan';
export { SCAN_DEFAULTS, normalizeScanOptions, sampleScanSurfaces, validateScanBuildings, type ScanBuilding, type ScanOptions, type ScanSamples } from './surface-scan';

export * from './HeatDelivery';
