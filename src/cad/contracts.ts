import type { BuildingDocument } from '../architecture/types';

export type XY = [number, number];
export type Unit = 'mm' | 'cm' | 'm' | 'in' | 'ft';
export type Level = BuildingDocument['levels'][number];
export type Affine = [number, number, number, number, number, number];
export interface OptionsV1 {
  version: 1;
  unit?: Unit;
  confirmScale?: boolean;
  calibration?: { points: [XY, XY]; metres: number };
  layerMap?: Record<string, 'wall' | 'door' | 'window' | 'annotation'>;
  blockMap?: Record<string, string>;
  levels?: Level[];
  heightDefaults?: Partial<Record<'wall' | 'door' | 'window' | 'sill', number>>;
  ignoreLayers?: string[];
}
export interface Issue {
  code: string;
  severity: 'warning' | 'blocking';
  refs: string[];
  reason: string;
  action: string;
}
export interface Source {
  layer: string;
  handle: string;
  instances: string[];
  points: XY[];
  origin: 'measured' | 'inferred' | 'default' | 'confirmed';
}
export type Status = 'ready' | 'needs-confirmation' | 'unsupported' | 'failed';
export interface ParserStats {
  reader: 'ezdxf';
  version: string;
  format: 'AC1015' | 'AC1032';
  modelEntities: number;
  modelLayers: number;
  types: Record<string, number>;
  paperEntities: number;
  blocks: number;
  attributes: number;
}
export interface CadModelV1 {
  version: 1;
  parser: ParserStats;
  unitCode: number;
  layers: string[];
  entities: import('./read-dxf').Entity[];
  blocks: [string, { header: import('./read-dxf').Entity; items: import('./read-dxf').Entity[] }][];
}
export interface ReportV1 {
  parser?: ParserStats;
  version: 1;
  status: Status;
  toolVersion: string;
  inputSha256: string;
  optionsSha256: string;
  unit: Unit | null;
  transforms: Record<string, { forward: Affine; inverse: Affine }>;
  entities: { total: number; used: number; ignored: number; unresolved: number };
  assumptions: string[];
  issues: Issue[];
}
type Artifacts = { sources: Record<string, Source[]>; overlay: string };
export type ConversionResultV1 =
  | (Artifacts & { exit: 0; report: ReportV1 & { status: 'ready'; unit: Unit };
      building: BuildingDocument })
  | (Partial<Artifacts> & { building?: never } & (
      { exit: 2; report: ReportV1 & { status: 'needs-confirmation' } }
      | { exit: 3; report: ReportV1 & { status: 'unsupported' } }
      | { exit: 4; report: ReportV1 & { status: 'failed' } }
    ));
