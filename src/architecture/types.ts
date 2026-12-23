import type { Group, MeshStandardMaterial, Box3 } from 'three';

export type Point = [number, number, number];
interface Base {
  id: string;
  levelId: string;
}
interface Located extends Base {
  position: Point;
  rotation: Point;
}
export interface StraightWall extends Located {
  kind: 'wall';
  path: Point[];
  radius?: number;
  width: number;
  height: number;
  close: boolean;
}
export interface Door extends Base {
  kind: 'door';
  wallId: string;
  segment: number;
  offset: number;
  sill: 0;
  width: number;
  height: number;
}
export interface WindowOpening extends Omit<Door, 'kind' | 'sill'> {
  kind: 'window';
  sill: number;
}
export type Opening = Door | WindowOpening;
export interface Stair extends Located {
  kind: 'stair';
  toLevelId: string;
  slabId: string;
  steps: number;
  width: number;
  run: number;
  height: number;
}
export interface Panel extends Located {
  kind: 'railing' | 'glazing';
  width: number;
  height: number;
  panes: number;
}
export const furnitureKinds = [
  'sofa',
  'bed',
  'desk',
  'table',
  'case',
  'rug',
  'coffee',
  'plant',
  'lamp',
  'shelf',
  'bench',
  'art',
  'column',
  'monitor',
] as const;
export interface Furniture extends Located {
  kind: 'furniture';
  model: (typeof furnitureKinds)[number];
  width: number;
  depth: number;
  height: number;
}
export interface Slab extends Located {
  well?: { x: number; z: number; width: number; depth: number };
  kind: 'slab';
  width: number;
  depth: number;
  thickness: number;
}
export interface Chair extends Located {
  kind: 'chair';
  width: number;
  depth: number;
  height: number;
}
export type Element =
  StraightWall | Opening | Slab | Chair | Stair | Panel | Furniture;
export interface BuildingDocument {
  schemaVersion: 1;
  unit: 'm';
  id: string;
  levels: { id: string; name: string; elevation: number; height: number }[];
  elements: Element[];
}
export interface Diagnostic {
  severity: 'error';
  code: string;
  elementId: string;
  fieldPath: string;
  message: string;
  suggestion: string;
}
export type ValidationResult =
  | { ok: true; document: BuildingDocument; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };
export type ResolvedPart =
  | Chair
  | Slab
  | Stair
  | Panel
  | Furniture
  | (StraightWall & { doors: Opening[] })
  | (Opening & Located);
export interface PartOptions {
  detail?: 'basic' | 'refined';
  materials?: Record<string, MeshStandardMaterial>;
}
export interface PartHandle {
  root: Group;
  slots: Record<string, MeshStandardMaterial>;
  bounds: Box3;
  dispose(): void;
}
