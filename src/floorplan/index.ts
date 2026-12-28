import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Wall } from '../core/Wall';
import {
  prepareWallPaths, points, type PlanData, type XY,
} from './walls';
import { bakeLighting, projectLighting } from './lighting';
import { furnish } from './furniture';
export * from './walls';
const palette: Record<string, number> = {
  wall: 0xfaf9f6,
  fabric: 0xddd8cf,
  wood: 0xc8ad8c,
  metal: 0x655f59,
  rug: 0x93a6a2,
  frame: 0x908f88,
  sill: 0xedeae4,
  door: 0xe3d7c6,
  glass: 0x96b9c0,
  lamp: 0xffdc91,
};
const finishes: Record<string, T.MeshStandardMaterialParameters> = {
  frame: { metalness: 0.24, roughness: 0.45 },
  metal: { metalness: 0.62, roughness: 0.32 },
  glass: {
    roughness: 0.18, transparent: true, opacity: 0.43, depthWrite: false,
  },
  door: { roughness: 0.58 },
  wood: { roughness: 0.64 },
  fabric: { roughness: 0.98 },
};
const mat = (role: string, c: number) =>
  new T.MeshStandardMaterial({ color: palette[role] ?? c, roughness: 0.84, ...finishes[role] });
const block = (
  parent: T.Group,
  role: string,
  c: number,
  size: [number, number, number],
  ...placement: [pos: [number, number, number], radius?: number]
) => {
  const [pos, radius] = placement;
  const geom = radius
    ? new RoundedBoxGeometry(...size, 2, radius)
    : new T.BoxGeometry(...size);
  const obj = new T.Mesh(geom, mat(role, c));
  obj.position.set(...pos);
  parent.add(obj);
  return obj;
};
// Batch only inside each logical layer. Identical glazing without depth writes
// can share one draw in the window layer. Keep overlapping rails and doors separate.
const batchFixtures = (root: T.Group, windows = false) => {
  type Part = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  const buckets = new Map<string, Part[]>();
  root.updateMatrixWorld(true);
  const groups = root.children.filter((child) => child instanceof T.Group);
  for (const group of groups) {
    group.traverse((child) => {
      if (child instanceof T.Mesh && !child.material.map
        && (!child.material.transparent || (windows && !child.material.depthWrite))) {
        const { color, metalness, roughness } = child.material;
        const key = [color.getHex(), metalness, roughness, child.material.opacity, child.material.transparent].join('/');
        const bucket = buckets.get(key) ?? [];
        bucket.push(child);
        buckets.set(key, bucket);
      }
    });
  }
  for (const parts of buckets.values()) {
    if (parts.length > 1) {
      const geometries = parts.map((part) => {
        const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
        return geo.applyMatrix4(part.matrixWorld);
      });
      const merged = mergeGeometries(geometries, false);
      geometries.forEach((g) => g.dispose());
      if (merged) {
        root.add(new T.Mesh(merged, parts[0].material));
        for (const part of parts) {
          part.removeFromParent();
          part.geometry.dispose();
          if (part.material !== parts[0].material) {
            part.material.dispose();
          }
        }
      }
    }
  }
  for (const group of groups) {
    if (!group.getObjectByProperty('isMesh', true)) {
      group.removeFromParent();
    }
  }
};

type Portal = import('./walls').Opening & { wall: string; ends: [XY, XY] };
export type FloorLayer = 'walls' | 'floor' | 'doors' | 'windows' | 'furniture' | 'outdoor';

export class FloorPlan extends T.Group {
  readonly walls: PlanData['walls'];
  readonly rooms: PlanData['rooms'];
  readonly doors: Portal[];
  readonly windows: Portal[];
  readonly furniture: PlanData['furniture'];
  readonly bounds: T.Box3;
  readonly ranges: { ids: string[]; first: number; count: number }[] = [];
  readonly partsByLayer = new Map<FloorLayer, T.Group>();
  private readonly layered: boolean;
  constructor({
    layered = false,
    data,
    furniture = true,
    wallHeight = 1.32,
  }: {
    layered?: boolean;
    data: PlanData;
    furniture?: boolean;
    style?: 'white-model';
    wallHeight?: number;
  }) {
    super();
    this.layered = layered;
    this.walls = data.walls;
    this.rooms = data.rooms;
    this.furniture = data.furniture;
    const openings = data.walls.flatMap((w) =>
      (w.openings || []).map((o) => ({ wall: w.id, ...o, ends: points(w, o) })));
    this.windows = openings.filter((o) => o.type === 'window');
    this.doors = openings.filter((o) => o.type === 'door');
    const guards = new Set(data.guardWalls || []);
    this.bounds = this.addWalls(data, guards, wallHeight);
    this.addFloor(data);
    this.addRails(data, guards);
    openings.forEach((o) => this.addOpening(o, wallHeight));
    if (furniture) {
      this.addFurniture(data);
    }
    if (layered) {
      this.partsByLayer.forEach((group, key) => batchFixtures(group, key === 'windows'));
    } else {
      batchFixtures(this);
    }
    this.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  private addPart(layer: FloorLayer, part: T.Object3D) {
    if (!this.layered) {
      this.add(part);
      return;
    }
    let group = this.partsByLayer.get(layer);
    if (!group) {
      group = new T.Group();
      group.name = `layer-${ layer}`;
      this.partsByLayer.set(layer, group);
      this.add(group);
    }
    group.add(part);
  }

  private addWalls(data: PlanData, guards: Set<string>, wallHeight: number) {
    const paths = prepareWallPaths(
      guards.size
        ? {
          ...data,
          walls: data.walls.filter((w) => !guards.has(w.id)),
        }
        : data,
      wallHeight,
    );
    if (!paths.length) {
      throw Error('No valid walls');
    }
    const material = mat('wall', 0);
    const wall = new Wall({ walls: paths.map((p) => p.data), material });
    // Wall skips paths for which no geometry can be built. Do not let
    // that silently shift the source IDs of every subsequent triangle.
    if (wall.children.length !== paths.length) {
      wall.dispose();
      material.dispose();
      throw Error('Cannot map incomplete wall geometry to source paths');
    }
    let first = 0;
    const parts = wall.children.map((child, i) => {
      const g = (child as T.Mesh).geometry;
      const geo = g.index ? g.toNonIndexed() : g;
      const count = geo.getAttribute('position').count / 3;
      this.ranges.push({ ids: paths[i].ids, first, count });
      first += count;
      return geo;
    });
    const merged = mergeGeometries(parts, false);
    parts.forEach((g, i) => {
      if (g !== (wall.children[i] as T.Mesh).geometry) {
        g.dispose();
      }
    });
    wall.dispose();
    if (!merged) {
      material.dispose();
      throw Error('Incompatible wall geometry attributes');
    }
    const shell = new T.Mesh(merged, material);
    shell.name = 'walls';
    shell.userData.ranges = this.ranges;
    this.addPart('walls', shell);
    return new T.Box3().setFromObject(shell);
  }

  private addFloor(data: PlanData) {
    const { min, max } = this.bounds;
    const outline: XY[] = data.outline?.length
      ? data.outline
      : [
        [min.x * 1000, min.z * 1000],
        [max.x * 1000, min.z * 1000],
        [max.x * 1000, max.z * 1000],
        [min.x * 1000, max.z * 1000],
      ];
    const slab = new T.Mesh(
      new T.ExtrudeGeometry(
        new T.Shape(outline.map(([x, z]) => new T.Vector2(x / 1000, -z / 1000))),
        { depth: 0.18, bevelEnabled: false },
      ),
      mat('floor', 0xdad4c9),
    );
    slab.rotation.x = -Math.PI / 2;
    slab.position.y = -0.181;
    this.addPart('floor', slab);
    for (const surface of data.surfaces || []) {
      const shape = new T.Shape(surface.outline.map(([x, z]) => new T.Vector2(x / 1000, -z / 1000)));
      const material = mat(
        'outdoor',
        { grass: 0xa7b692, deck: 0xc7b295, paving: 0xc2c3bf }[surface.mat],
      );
      if (surface.mat !== 'grass') {
        const texels = new Uint8Array(64 * 64 * 4);
        for (let i = 0; i < 4096; i++) {
          const seam = i % 64 === 0 || (surface.mat === 'paving' && i < 64);
          const v = seam ? 212 : 255;
          texels.set([v, v, v, 255], i * 4);
        }
        const map = new T.DataTexture(texels, 64, 64);
        map.wrapS = T.RepeatWrapping;
        map.wrapT = T.RepeatWrapping;
        map.repeat.set(surface.mat === 'deck' ? 6 : 2, 2);
        map.magFilter = T.LinearFilter;
        map.minFilter = T.LinearMipmapLinearFilter;
        map.generateMipmaps = true;
        map.needsUpdate = true;
        material.map = map;
      }
      const patch = new T.Mesh(new T.ShapeGeometry(shape), material);
      patch.name = surface.mat;
      patch.rotation.x = -Math.PI / 2;
      patch.position.y = 0.002;
      this.addPart('outdoor', patch);
    }
  }

  private addRails(data: PlanData, guards: Set<string>) {
    const guardPaths = data.walls
      .filter((w) => guards.has(w.id))
      .map((w) => [w.a, w.b]);
    for (const path of [...(data.rails || []), ...guardPaths]) {
      for (let i = 1; i < path.length; i++) {
        const [x, z] = path[i - 1];
        const [u, v] = path[i];
        const g = new T.Group();
        const length = Math.hypot(u - x, v - z) / 1000;
        g.position.set((x + u) / 2000, 0, (z + v) / 2000);
        g.rotation.y = -Math.atan2(v - z, u - x);
        this.addPart('outdoor', g);
        block(g, 'wood', 0, [length + 0.01, 0.055, 0.09], [0, 1, 0]);
        block(g, 'wall', 0, [length + 0.01, 0.15, 0.12], [0, 0.075, 0]);
        block(
          g,
          'glass',
          0x92cacf,
          [length, 0.86, 0.02],
          [0, 0.56, 0],
        );
        if ((i - 1) % 5 === 0) {
          block(g, 'metal', 0, [0.04, 1, 0.04], [-length / 2, 0.5, 0]);
        }
      }
    }
  }

  private addOpening(o: Portal, wallHeight: number) {
    const [[x, z], [u, v]] = o.ends;
    const g = new T.Group();
    g.position.set((x + u) / 2000, 0, (z + v) / 2000);
    g.rotation.y = -Math.atan2(v - z, u - x);
    this.addPart(o.type === 'window' ? 'windows' : 'doors', g);
    const w = Math.hypot(x - u, z - v) / 1000;
    const win = o.type === 'window';
    const y = win ? (o.sill ?? 780) / 1000 : 0;
    const h = Math.min(wallHeight, (o.head ?? 2150) / 1000) - y;
    if (h <= 0) {
      return;
    }
    for (const sign of [-1, 1]) {
      block(
        g,
        'frame',
        0,
        [0.042, h, 0.12],
        [(sign * (w - 0.042)) / 2, y + h / 2, 0],
      );
    }
    if (o.hinge && o.side) {
      const pivot = new T.Group();
      const sign = o.hinge === 'from' ? 1 : -1;
      pivot.position.x = (-sign * (w - 0.08)) / 2;
      pivot.rotation.y = -o.side * sign * 1.42;
      g.add(pivot);
      block(
        pivot,
        'door',
        0,
        [w - 0.08, h, 0.045],
        [(sign * (w - 0.08)) / 2, h / 2, 0],
      );
      block(
        pivot,
        'metal',
        0,
        [0.1, 0.03, 0.1],
        [sign * (w - 0.2), Math.min(0.9, h * 0.8), 0],
      );
    } else if (win || o.sliding) {
      for (const dy of [0, h]) {
        const sill = win && dy === 0 && y > 0;
        block(
          g, sill ? 'sill' : 'frame', 0,
          sill ? [w + 0.065, 0.055, 0.31] : [w, 0.036, 0.16], [0, y + dy, 0],
        );
      }
      const offset = o.sliding || o.style === 'slideWindow';
      for (const dx of offset ? [-0.024, 0.024] : [0]) {
        block(g, 'frame', 0, [0.026, h, 0.06], [dx, y + h / 2, 0]);
      }
      if (offset) {
        block(g, 'metal', 0, [w, 0.015, 0.035], [0, y + 0.023, 0.05]);
      }
      block(
        g,
        'glass',
        0x92cacf,
        [w, h, 0.018],
        [0, y + h / 2, 0],
      );
    }
  }

  private addFurniture(data: PlanData) {
    for (const item of data.furniture) {
      const g = new T.Group();
      const [w, d] = item.size.map((n) => n / 1000);
      g.position.set(item.at[0] / 1000, 0, item.at[1] / 1000);
      g.rotation.y = ((item.rot || 0) * Math.PI) / 180;
      const h =
        (
          {
            sofa: 0.89,
            bed: 0.86,
            coffee: 0.41,
            table: 0.76,
            desk: 0.75,
          } as Record<string, number>
        )[item.model] ?? 0.8;
      const oval = (
        x: number,
        z: number,
        size: [number, number],
        vertical: [number, number],
        role: string,
      ) => {
        const [width, depth] = size;
        const [y, height] = vertical;
        const m = new T.Mesh(
          new T.CylinderGeometry(1, 1, height, 48),
          mat(role, 0),
        );
        m.scale.set(width / 2, 1, depth / 2);
        m.position.set(x, y, z);
        g.add(m);
      };
      if (item.source === 'oval-estimate') {
        oval(0, 0, [w, d], [h, 0.055], 'wood');
        oval(0, 0, [0.24, 0.24], [h / 2, h], 'metal');
        oval(0, 0, [0.42, 0.42], [0.02, 0.04], 'metal');
      } else if (item.model === 'toilet') {
        oval(0, 0.06, [w * 0.85, d * 0.76], [0.21, 0.42], 'wall');
        oval(0, 0.06, [w * 0.6, d * 0.5], [0.42, 0.015], 'fabric');
        block(g, 'wall', 0, [w, 0.76, d * 0.24], [0, 0.38, -d * 0.38], 0.04);
      } else if (item.model === 'chair') {
        block(g, 'fabric', 0, [w, 0.46, d], [0, 0.23, 0], 0.05);
        block(g, 'fabric', 0, [w, 0.45, 0.08], [0, 0.65, -d / 2], 0.035);
      } else {
        furnish(
          {
            model: item.model,
            width: w,
            height: h,
            depth: d,
            position: [0, 0, 0],
          },
          g,
          (...args) => block(g, ...args),
          mat,
          'refined',
        );
      }
      for (const [x, z] of item.fixtures || []) {
        const hob = item.fixtures.length > 1;
        oval(
          x / 1000,
          z / 1000,
          [hob ? 0.28 : 0.38, hob ? 0.28 : 0.38],
          [h + 0.03, 0.036],
          hob ? 'metal' : 'fabric',
        );
        if (!hob) {
          block(
            g,
            'metal',
            0,
            [0.035, 0.2, 0.035],
            [x / 1000, h + 0.1, z / 1000 - 0.2],
          );
        }
      }
      this.addPart('furniture', g);
    }
  }

  private lighting?: T.CanvasTexture;

  setNight(enabled: boolean, roots: T.Object3D[] = [this]) {
    if (!this.lighting && enabled) {
      this.lighting = bakeLighting(this);
    }
    const map = this.lighting;
    if (!map) {
      return;
    }
    for (const root of roots) {
      if (enabled) {
        projectLighting(root, this.bounds, map);
      }
      root.traverse((obj) => {
        if (obj instanceof T.Mesh && obj.material.lightMap === map) {
          obj.material.lightMapIntensity = enabled ? 3.3 : 0;
          if (obj.material.transparent) {
            obj.material.emissive.setHex(enabled ? 0xff9d46 : 0);
            obj.material.emissiveIntensity = enabled ? 0.85 : 0;
          }
        }
      });
    }
  }

  dispose() {
    this.lighting?.dispose();
    this.lighting = undefined;
    this.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    this.clear();
  }
}
