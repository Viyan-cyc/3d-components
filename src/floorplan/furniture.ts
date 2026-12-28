import {
  Mesh,
  CylinderGeometry,
  SphereGeometry,
  type Group,
  type MeshStandardMaterial,
} from 'three';
// Adapted from dev_cyc1 d32cac1 src/architecture/furniture.ts. Respect measured footprints.
type Furniture = {
  model: string;
  width: number;
  height: number;
  depth: number;
  position: number[];
};
type PartOptions = { detail: string };
type MakeBox = (
  role: string,
  c: number,
  size: [number, number, number],
  pos: [number, number, number],
  radius: number,
) => Mesh;

type Block = (
  role: string,
  size: [number, number, number],
  pos: [number, number, number],
) => Mesh;
const addStorageOrTable = (p: Furniture, block: Block) => {
  const { width: w, height: h, depth: d } = p;
  switch (p.model) {
    case 'shelf':
      block('rug', [w, h, 0.08], [0, h / 2, -d / 2 + 0.04]);
      for (let j = 0; j <= 5; j++) {
        block('wood', [w, 0.04, d], [0, 0.02 + (j * (h - 0.04)) / 5, 0]);
        if (j < 5) {
          for (let k = 0; k < Math.floor(w / 0.115); k++) {
            if ((j * 13 + k * 7) % 9 >= 3) {
              const size = h * (0.08 + ((j + k) % 5) * 0.016);
              block(
                ['wall', 'wood', 'cap', 'fabric'][k % 4],
                [0.088, size, d * 0.6],
                [
                  -w * 0.5 + 0.07 + k * 0.115,
                  (j * (h - 0.04)) / 5 + 0.04 + size / 2,
                  0,
                ],
              );
            }
          }
        }
      }
      break;
    case 'table':
    case 'desk':
      block('wood', [w, 0.076, d], [0, h - 0.038, 0]);
      for (const i of [-1, 1]) {
        for (const j of [-1, 1]) {
          block(
            'metal',
            [0.06, h - 0.076, 0.06],
            [i * (w / 2 - 0.12), (h - 0.076) / 2, j * (d / 2 - 0.09)],
          );
        }
      }
      if (p.model === 'table') {
        const n = Math.min(12, Math.max(2, Math.round(w / 0.95)));
        for (let i = 0; i < n; i++) {
          for (const sign of [-1, 1]) {
            block(
              'wall',
              [0.27, 0.024, 0.24],
              [w * ((i + 0.5) / n - 0.5), h + 0.012, sign * d * 0.28],
            );
          }
        }
      }
      break;
    default:
      break;
  }
};
const addSeatingOrBed = (p: Furniture, block: Block) => {
  const { width: w, height: h, depth: d } = p;
  switch (p.model) {
    case 'sofa': {
      block('fabric', [w, h * 0.43, d], [0, h * 0.25, 0]);
      block('fabric', [w, h * 0.65, d * 0.21], [0, h * 0.67, -d * 0.395]);
      const n = Math.max(2, Math.round(w / 0.87));
      for (let i = 0; i < n; i++) {
        const x = (w - 0.32) * ((i + 0.5) / n - 0.5);
        block(
          'wall',
          [(w - 0.32) / n - 0.018, h * 0.19, d * 0.74],
          [x, h * 0.535, d * 0.113],
        );
        block(
          'wall',
          [(w - 0.32) / n - 0.021, h * 0.46, d * 0.18],
          [x, h * 0.75, -d * 0.21],
        ).rotation.x = -0.11;
      }
      for (const i of [-1, 1]) {
        block(
          'fabric',
          [0.15, 0.48 * h, d],
          [i * (w / 2 - 0.075), h * 0.57, 0],
        );
      }
      break;
    }
    case 'bed':
      block('wood', [w, h * 0.36, d], [0, h * 0.19, 0]);
      block('wall', [w * 0.98, h * 0.2, d], [0, h * 0.45, 0]);
      block('fabric', [w, h * 0.12, d * 0.68], [0, h * 0.59, d * 0.16]);
      block('rug', [w, 0.024, d * 0.2], [0, h * 0.66, d * 0.31]);
      block('wood', [w, h, 0.12], [0, h / 2, -d / 2 + 0.06]);
      for (const i of [-1, 1]) {
        block(
          'wall',
          [w * 0.42, h * 0.18, d * 0.23],
          [i * w * 0.24, 0.63 * h, -d * 0.34],
        );
      }
      break;
    default:
      break;
  }
};
type Finish = (s: string, c: number) => MeshStandardMaterial;
type Cylinder = (
  slot: string,
  rt: number,
  rb: number,
  height: number,
  y: number,
) => void;
const addPlant = (
  p: Furniture,
  root: Group,
  material: Finish,
  cylinder: Cylinder,
  refined: boolean,
) => {
  const { width: w, height: h } = p;
  const r = w * (refined ? 0.217 : 0.16);
  if (refined) {
    cylinder('rug', r * 0.92, r * 0.92, 0.012, h * 0.34);
    cylinder('wall', r * 1.025, r, 0.028, h * 0.325);
  }
  cylinder('wall', r, r * 0.76, h * 0.34, h * 0.17);
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4;
    const t = refined ? 0.14 + ((i * 17) % 23) / 24 : 0.24 + (i % 7) * 0.16;
    const l = refined
      ? Math.min(h * (0.24 + (i % 5) * 0.022), (w * 0.236) / Math.sin(t))
      : h * (0.21 + (i % 5) * 0.031);
    const geo = new SphereGeometry(1, 10, 7)
      .scale((refined ? 0.088 : 0.075) * w, l, (refined ? 0.052 : 0.035) * w)
      .rotateZ(t)
      .rotateY(a);
    const leaf = new Mesh(geo, material('plant', 0x819275));
    leaf.position.set(
      -Math.cos(a) * Math.sin(t) * l,
      0.33 * h + Math.cos(t) * l,
      Math.sin(a) * Math.sin(t) * l,
    );
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    root.add(leaf);
  }
};
const makeCylinder = (root: Group, material: Finish): Cylinder => (
  slot: string,
  rt: number,
  rb: number,
  height: number,
  y: number,
) => {
  const obj = new Mesh(
    new CylinderGeometry(rt, rb, height, 32),
    material(slot, 0xd9d4cb),
  );
  obj.position.y = y;
  obj.castShadow = true;
  obj.receiveShadow = true;
  root.add(obj);
};

export const furnish = (
  p: Furniture,
  root: Group,
  box: MakeBox,
  material: (s: string, c: number) => MeshStandardMaterial,
  detail?: PartOptions['detail'],
) => {
  const refined = detail === 'refined';
  const { width: w, height: h, depth: d } = p;
  const block = (
    role: string,
    size: [number, number, number],
    pos: [number, number, number],
  ) => {
    const radius = (
      {
        sofa: role === 'wall' ? 0.078 : 0.069,
        bed:
          ({ wall: 0.062, fabric: 0.045 } as Record<string, number>)[role] ??
          0.009,
        table: 0.014,
        desk: 0.014,
        monitor: 0.017,
        rug: 0.009,
        case: 0.007,
      } as Partial<Record<Furniture['model'], number>>
    )[p.model];
    return box(role, 0xd5cbbc, size, pos, refined ? radius : 0);
  };
  const cylinder = makeCylinder(root, material);
  switch (p.model) {
    case 'plant':
      addPlant(p, root, material, cylinder, refined);
      break;
    case 'lamp':
      cylinder('metal', w * 0.32, w * 0.32, 0.04, 0.02);
      cylinder('metal', 0.018, 0.018, h * 0.9, h * 0.45);
      cylinder('lamp', w * 0.32, w * 0.5, h * 0.18, h * 0.91);
      break;
    case 'bed':
    case 'sofa':
      addSeatingOrBed(p, block);
      break;
    case 'coffee':
      cylinder('wood', w * 0.29, w * 0.31, h - 0.045, h * 0.5 - 0.0225);
      cylinder('wall', w / 2, w / 2, 0.045, h - 0.0225);
      break;
    case 'monitor':
      if (refined) {
        block('metal', [w * 0.36, 0.028, d * 0.26], [0, 0.014, -d * 0.3]);
      }
      block('metal', [w, h * 0.61, 0.04], [0, h * 0.695, -d * 0.36]);
      block('metal', [0.06, h * 0.4, 0.055], [0, h * 0.2, -d * 0.36]);
      block('fabric', [w * 0.78, 0.024, d * 0.3], [0, 0.012, d * 0.27]);
      break;
    case 'case':
    case 'bench':
      if (p.model === 'case' && refined && p.position[1] > h) {
        block('wall', [w, h, d], [0, h / 2, 0]);
        break;
      }
      block('wood', [w, h, d], [0, h / 2, 0]);
      block('wall', [w + 0.008, 0.035, d + 0.015], [0, h, 0]);
      break;
    case 'rug':
    case 'art':
    case 'column':
      if (p.model === 'rug' && refined) {
        block('rug', [w, h, d], [0, h / 2, 0]);
        for (let j = 0; j < 5; j++) {
          block(
            'fabric',
            [w * 0.96, 0.003, d * 0.005],
            [0, h, d * (0.412 - j * 0.016)],
          );
        }
        break;
      }
      block(
        ({ rug: 'rug', art: 'cap' } as Record<string, string>)[p.model] ??
          'wall',
        [w, h, d],
        [0, h / 2, 0],
      );
      break;
    default:
      addStorageOrTable(p, block);
  }
};
