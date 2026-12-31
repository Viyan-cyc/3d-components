import {
  Box3, Matrix4, Vector3, type Object3D, type Mesh,
} from 'three';
import type { SignalData } from './indoor-signal/types';

type Data = SignalData;
type Point = Data['source'];
type Bounds = { minY?: number; maxY?: number };
type Segment = {
  a: Vector3; b: Vector3; height: number;
  openings?: readonly (readonly [Vector3, Vector3])[];
};
type Target = { body: Object3D; radius?: number } & Bounds;
export interface SignalBindings {

  /** Inputs in world coordinates. The root is the local frame of both signal layers. */
  root: Object3D;
  metresPerUnit?: number;
  rooms: readonly (readonly Vector3[])[];
  source: Vector3;
  walls?: readonly Segment[];
  targets?: readonly Target[];

  /** Explicit local metre overrides for non-architectural assets. */
  barriers?: Data['walls'];
  zones?: Data['zones'];
}

/** Convert world-space geometry into local metres. Only explicit targets create avoidance zones. */
export const buildSignalData = (input: SignalBindings): Data => {
  const { root, metresPerUnit: scale = 1 } = input;
  root.updateWorldMatrix(true, false);
  if (!Number.isFinite(scale) || scale <= 0 || !root.matrixWorld.determinant()) {
    throw new Error('Invalid signal frame or unit scale');
  }
  const inverse = root.matrixWorld.clone().invert();
  // Eliminate sub-nanometre transform noise before inclusive height and contact tests.
  const metres = (x: number) => Math.round(x * 1e10) / 1e10;
  const rounded = (p: Vector3) => p.set(metres(p.x), metres(p.y), metres(p.z));
  const local = (p: Vector3) => rounded(p.clone().applyMatrix4(inverse).multiplyScalar(scale));
  const xz = (p: Vector3): Point => [p.x, p.z];
  const walls = (input.walls ?? []).map((w) => {
    const a = local(w.a); const b = local(w.b);
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (!length || Math.abs(a.y - b.y) > 1e-5 || !(w.height > 0)) {
      throw new Error('Invalid horizontal wall');
    }
    const offset = (world: Vector3) => {
      const p = local(world);
      return Math.min(length, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / length));
    };
    const gaps = (w.openings ?? []).map(([p, q]): Point => {
      const u = offset(p); const v = offset(q);
      return [Math.min(u, v), Math.max(u, v)];
    }).filter(([u, v]) => v > u);
    return {
      a: xz(a), b: xz(b), gaps, minY: a.y, maxY: metres(a.y + w.height * scale),
    };
  });
  const zones = (input.targets ?? []).map(({
    body, radius, minY, maxY,
  }) => {
    body.updateWorldMatrix(true, true);
    const bounds = new Box3();
    body.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh || mesh.userData.ignoreSignalBounds) {
        return;
      }
      const geometry = mesh.geometry;
      if (!geometry.boundingBox) {
        geometry.computeBoundingBox();
      }
      const matrix = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      bounds.union(geometry.boundingBox.clone().applyMatrix4(matrix));
    });
    if (bounds.isEmpty()) {
      throw new Error('Select the equipment body or provide an explicit zone');
    }
    const size = bounds.getSize(new Vector3());
    return {
      center: xz(rounded(bounds.getCenter(new Vector3()).multiplyScalar(scale))),
      radius: radius ?? Math.hypot(size.x, size.z) * scale / 2,
      minY: minY ?? metres(bounds.min.y * scale),
      maxY: maxY ?? metres(bounds.max.y * scale),
    };
  });
  return {
    source: xz(local(input.source)),
    rooms: input.rooms.map((r) => r.map((p) => xz(local(p)))),
    walls: [...walls, ...(input.barriers ?? [])],
    zones: [...zones, ...(input.zones ?? [])],
  };
};
