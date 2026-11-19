export {localToMercator,type MapFrameTarget} from './coordinates';
export * from './restored-map-suite'; // intake:restored-map-suite
// Pure validators/defaults for host integration; runtime sources remain unchanged.
export {normalize as normalizeMapExperienceParameters, themes as mapExperienceThemes} from './restored-map-suite/map-experience/parameters';
export {normalize as normalizeLogicalScatterOptions} from './restored-map-suite/logical-scatter/parameters';
export {validateData as validateLogicalScatterData} from './restored-map-suite/logical-scatter/model';
export {validateOutside as validateMapExperienceOutside} from './restored-map-suite/map-experience/outside';

export {SurfaceParticleScan,type SurfaceData} from './surface-particle-scan';
export {defaults as surfaceParticleScanDefaults,controls as surfaceParticleScanControls} from './surface-particle-scan/parameters';
export type {ScanOptions as SurfaceParticleScanOptions} from './surface-particle-scan/parameters';

export * from './geographic-scatter';
export {attachSurfaceParticleScan,type SurfaceScanHost} from './surface-particle-scan/map-host';

export {normalize as normalizeSurfaceParticleScanOptions} from './surface-particle-scan/parameters';
