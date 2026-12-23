import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { floorStrips } from './structure';
import { furnish } from './furniture';
import {
  type BufferGeometry,
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { Wall } from '../core/Wall';
import type { ResolvedPart, PartHandle, PartOptions } from './types';

type Triple = [number, number, number];
export function makeRoundedBox(size: Triple, radius: number): BufferGeometry {
  const r = Math.min(radius, Math.min(...size) * 0.48);
  return r > 0
    ? new RoundedBoxGeometry(...size, 1, r)
    : new BoxGeometry(...size);
}
export type MakeBox = (
  name: string,
  color: number,
  size: Triple,
  position: Triple,
  radius?: number,
) => Mesh;
const addDoor = (
  p: Extract<ResolvedPart, { kind: 'door' }>,
  root: Group,
  box: MakeBox,
) => {
  const w = p.width;
  const t = Math.min(0.052, w / 6, p.height / 6);
  for (const sign of [-1, 1]) {
    box(
      'frame',
      0x795941,
      [t, p.height - t, 0.22],
      [(sign * (w - t)) / 2, (p.height - t) / 2, 0],
    );
  }
  box('frame', 0x795941, [w, t, 0.22], [0, p.height - t / 2, 0]);
  const pivot = new Group();
  pivot.position.x = -w / 2 + t;
  pivot.rotation.y = -1.07;
  root.add(pivot);
  const leaf = box(
    'leaf',
    0xc59a6a,
    [w - 2 * t, p.height - t, 0.04],
    [(w - 2 * t) / 2, (p.height - t) / 2, 0],
  );
  const handle = box(
    'handle',
    0x454950,
    [t, 0.045, 0.115],
    [(w - 2 * t) * 0.86, p.height * 0.46, 0],
  );
  pivot.add(leaf, handle);
};
const assemble = (
  p: ResolvedPart,
  root: Group,
  material: (name: string, color: number) => MeshStandardMaterial,
  box: MakeBox,
  detail: PartOptions['detail'],
) => {
  const w = p.width;
  if (p.kind === 'wall') {
    const body = new Wall({
      material: material('wall', 0xf2efe7),
      walls: [
        {
          path: p.path,
          width: w,
          height: p.height,
          close: p.close,
          radius: p.radius,
          hole: p.doors.map((o) => ({
            segment: o.segment,
            path: [
              [o.offset, o.sill],
              [o.offset + o.width, o.sill],
              [o.offset + o.width, o.sill + o.height],
              [o.offset, o.sill + o.height],
            ],
          })),
        },
      ],
    });
    if (!body.children.length) {
      throw Error(`Wall geometry failed: ${p.id}`);
    }
    root.add(body);
    const cap = new Wall({
      material: material('cap', 0x285081),
      walls: [
        {
          path: p.path,
          width: w,
          height: 0.026,
          close: p.close,
          radius: p.radius,
        },
      ],
    });
    cap.position.y = p.height;
    root.add(cap);
  } else if (
    p.kind === 'glazing' ||
    p.kind === 'window' ||
    p.kind === 'railing'
  ) {
    const h = p.height;
    const n = p.kind === 'window' ? Math.max(1, Math.ceil(w / 1.3)) : p.panes;
    const glass = box('glass', 0xbcd5dd, [w, h, 0.018], [0, h / 2, 0]);
    glass.castShadow = false;
    for (let i = 0; i <= n; i++) {
      box(
        'metal',
        0x445664,
        [0.042, h, 0.069],
        [(i / n - 0.5) * (w - 0.042), h / 2, 0],
      );
    }
    for (const y of [0.035, h - 0.035]) {
      box('metal', 0x445664, [w, 0.068, 0.078], [0, y, 0]);
    }
  } else if (p.kind === 'furniture') {
    furnish(p, root, box, material, detail);
  } else if (p.kind === 'stair') {
    const tread = p.run / p.steps;
    const rise = p.height / p.steps;
    for (let i = 0; i < p.steps; i++) {
      const top = (i + 1) * rise;
      const x = (i + 0.5) * tread;
      box('wall', 0xeeeae2, [tread, top - 0.025, w], [x, (top - 0.025) / 2, 0]);
      box('wood', 0xd7bea1, [tread, 0.025, w], [x, top - 0.0125, 0]);
      box(
        'metal',
        0x445664,
        [0.024, 0.9, 0.024],
        [x, top + 0.45, w / 2 - 0.03],
      );
    }
    box(
      'metal',
      0x445664,
      [Math.hypot(p.run, p.height), 0.053, 0.058],
      [p.run / 2, p.height / 2 + 0.9 + rise / 2, w / 2 - 0.03],
    ).rotation.z = Math.atan2(p.height, p.run);
  } else if (p.kind === 'slab') {
    const finish =
      detail === 'refined' ? Math.min(0.012, p.thickness * 0.2) : 0;
    if (finish) {
      for (const board of floorStrips(p, 0.5, 0.009)) {
        box(
          'floor',
          0xdfd9cc,
          [board.width, finish, board.depth],
          [board.x, -finish / 2, board.z],
        );
      }
    }
    const strip = (x: number, z: number, width: number, depth: number) => {
      if (width > 1e-6 && depth > 1e-6) {
        box(
          'floor',
          0xdfd9cc,
          [width, p.thickness - finish, depth],
          [x, -(p.thickness + finish) / 2, z],
        );
      }
    };
    const q = p.well;
    if (!q) {
      strip(0, 0, w, p.depth);
    } else {
      for (const i of [-1, 1]) {
        const dx = (w - q.width) / 2 - i * q.x;
        const dz = (p.depth - q.depth) / 2 - i * q.z;
        strip((i * (w - dx)) / 2, 0, dx, p.depth);
        strip(q.x, (i * (p.depth - dz)) / 2, q.width, dz);
      }
    }
  } else if (p.kind === 'door') {
    addDoor(p, root, box);
  } else if (p.kind === 'chair') {
    const d = p.depth;
    const h = p.height;
    box('seat', 0x628994, [w, 0.12 * h, d], [0, h * 0.49, 0]);
    box('back', 0xcea980, [w, 0.45 * h, d * 0.105], [0, h * 0.775, -d * 0.447]);
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        box(
          'legs',
          0x485260,
          [w * 0.075, h * 0.43, d * 0.075],
          [x * w * 0.4, h * 0.215, z * d * 0.4],
        );
      }
    }
  } else {
    throw Error('Unsupported architecture part');
  }
};

/** Returned geometry is local. Scene nodes own the transform. */
export const createPart = (
  p: ResolvedPart,
  options: PartOptions = {},
): PartHandle => {
  const root = new Group();
  const slots: PartHandle['slots'] = {};
  const owned = new Set<MeshStandardMaterial>();
  const material = (name: string, color: number) => {
    if (!slots[name]) {
      const supplied = options.materials?.[name];
      const mat =
        supplied ?? new MeshStandardMaterial({ color, roughness: 0.78 });
      if (!supplied) {
        if (name === 'glass') {
          mat.transparent = true;
          mat.opacity = 0.22;
          mat.depthWrite = false;
        }
        mat.name = name;
        owned.add(mat);
      }
      slots[name] = mat;
    }
    return slots[name];
  };
  const box: MakeBox = (name, color, [w, h, d], [x, y, z], radius = 0) => {
    const bevel =
      options.detail === 'refined' && (name === 'seat' || name === 'back')
        ? 0.04
        : radius;
    const mesh = new Mesh(
      makeRoundedBox([w, h, d], bevel),
      material(name, color),
    );
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  assemble(p, root, material, box, options.detail);
  const bounds = new Box3().setFromObject(root, true);
  let disposed = false;
  return {
    root,
    slots,
    bounds,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      const geo = new Set<BufferGeometry>();
      root.traverse((o) => {
        if (o instanceof Mesh) {
          geo.add(o.geometry);
        }
      });
      geo.forEach((g) => g.dispose());
      owned.forEach((m) => m.dispose());
      root.clear();
    },
  };
};
