import { straightRun, stairValid, wellValid } from './structure';
import { Vector2 } from 'three';
import { filletPolyline } from '../utils/filletUtils';
import { validWallRails } from '../utils/wall-rails';
import { furnitureKinds, type Slab } from './types';
import type {
  Diagnostic,
  ValidationResult,
  BuildingDocument,
  Opening,
  ResolvedPart,
  StraightWall,
} from './types';

const record = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const number = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const vector = (v: unknown): v is [number, number, number] =>
  Array.isArray(v) && v.length === 3 && v.every(number);

type Report = (path: string, code: string, id?: string) => void;
const validateRows = (d: Record<string, unknown>, fail: Report) => {
  const ids = new Set<string>();
  const levels = new Set<string>();
  const identify = (value: unknown, path: string) => {
    if (typeof value !== 'string' || !value.trim()) {
      fail(path, 'ID');
      return '';
    }
    if (ids.has(value)) {
      fail(path, 'DUPLICATE', value);
    }
    ids.add(value);
    return value;
  };
  identify(d.id, 'id');
  ['levels', 'elements'].forEach((key) => {
    const rows = d[key];
    if (!Array.isArray(rows) || !rows.length) {
      fail(key, 'EMPTY');
      return;
    }
    rows.forEach((item, i) => {
      const p = `${key}[${i}].`;
      if (!record(item)) {
        fail(p, 'OBJECT');
        return;
      }
      const id = identify(item.id, `${p}id`);
      const check = (ok: boolean, k: string, c = 'INVALID') => {
        if (!ok) {
          fail(p + k, c, id);
        }
      };
      const positive = (k: string) => {
        const v = item[k];
        check(number(v) && v > 0, k, 'POSITIVE');
      };
      if (key === 'levels') {
        levels.add(id);
        positive('height');
        check(number(item.elevation), 'elevation');
        check(
          typeof item.name === 'string' && Boolean(item.name.trim()),
          'name',
        );
        return;
      }
      check(
        typeof item.levelId === 'string' && levels.has(item.levelId),
        'levelId',
        'LEVEL',
      );
      positive('width');
      if (item.kind !== 'slab') {
        positive('height');
      }
      if (item.kind === 'glazing' || item.kind === 'railing') {
        check(
          Number.isInteger(item.panes) &&
            Number(item.panes) > 0 &&
            Number(item.panes) <= 100,
          'panes',
        );
      }
      if (item.kind === 'stair') {
        positive('run');
        check(
          Number.isInteger(item.steps) &&
            Number(item.steps) > 1 &&
            Number(item.steps) <= 256,
          'steps',
        );
      }
      if (item.kind === 'door' || item.kind === 'window') {
        check(Number.isInteger(item.segment), 'segment');
        check(
          item.kind === 'door'
            ? item.sill === 0
            : number(item.sill) && item.sill > 0,
          'sill',
        );
        check(number(item.offset) && item.offset > 0, 'offset');
        return;
      }
      check(vector(item.position), 'position');
      check(
        vector(item.rotation) &&
          item.rotation[0] === 0 &&
          item.rotation[2] === 0,
        'rotation',
      );
      if (item.kind === 'wall') {
        const pathIsVectorArray = Array.isArray(item.path) && item.path.every(vector);
        const v = item.path;
        check(
          Array.isArray(v) &&
            v.length >= (item.close ? 3 : 2) &&
            v.every(vector) &&
            v.every((p, j) =>
              p[1] === 0 &&
                ((!j && !item.close) ||
                  Math.hypot(
                    p[0] - v[(j + v.length - 1) % v.length][0],
                    p[2] - v[(j + v.length - 1) % v.length][2],
                  ) > 1e-5)),
          'path',
        );
        check(typeof item.close === 'boolean', 'close');
        check(
          item.radius === undefined ||
            item.radius === 0 ||
            (number(item.radius) && item.radius > Number(item.width) / 2),
          'radius',
        );
        if (pathIsVectorArray && number(item.width) && (item.radius === undefined || number(item.radius))) {
          const points = (item.path as [number, number, number][]).map(([x, , z]) => new Vector2(x, z));
          const closed = item.close === true;
          const samples = filletPolyline(points, number(item.radius) ? item.radius : 0, 8, closed);
          check(validWallRails(samples, item.width / 2, closed), 'path', 'WALL_TURN');
        }
      } else if (
        item.kind === 'slab' ||
        item.kind === 'chair' ||
        item.kind === 'furniture'
      ) {
        positive('depth');
        if (item.kind === 'furniture') {
          check(
            furnitureKinds.some((k) => k === item.model),
            'model',
          );
        }
        if (item.kind === 'slab') {
          positive('thickness');
          check(wellValid(item as unknown as Slab), 'well');
        }
      } else if (!['stair', 'railing', 'glazing'].includes(String(item.kind))) {
        fail(`${p}kind`, 'UNSUPPORTED', id);
      }
    });
  });
};
const validateOpenings = (doc: BuildingDocument, fail: Report) => {
  const walls = new Map(doc.elements
    .filter((w): w is StraightWall => w.kind === 'wall')
    .map((w) => [w.id, w]));
  const openings = new Map<string, Opening[]>();
  doc.elements.forEach((o, i) => {
    if (o.kind === 'stair' && !stairValid(doc, o)) {
      fail(`elements[${ i }].slabId`, 'BLOCKED_STAIR', o.id);
    }
    if (o.kind !== 'door' && o.kind !== 'window') {
      return;
    }
    const w = walls.get(o.wallId);
    const p = `elements[${i}].`;
    if (!w || w.levelId !== o.levelId) {
      fail(`${p}wallId`, 'WALL', o.id);
      return;
    }
    const run = straightRun(w, o.segment);
    if (!run) {
      fail(`${p }segment`, 'SEGMENT', o.id);
      return;
    }
    if (o.offset + o.width >= run.length) {
      fail(`${p}offset`, 'OUTSIDE', o.id);
    }
    if (o.height + o.sill >= w.height) {
      fail(`${p}height`, 'OUTSIDE', o.id);
    }
    const others = openings.get(w.id) ?? [];
    if (
      others.some((x) =>
        x.segment === o.segment &&
          x.offset <= o.offset + o.width &&
          o.offset <= x.offset + x.width)
    ) {
      fail(`${p}offset`, 'OVERLAP', o.id);
    }
    others.push(o);
    openings.set(w.id, others);
  });
};

/** Openings are measured from the start tangent of each straight run. */
export const validateBuilding = (input: unknown): ValidationResult => {
  const diagnostics: Diagnostic[] = [];
  const fail = (fieldPath: string, code: string, id = '') =>
    diagnostics.push({
      severity: 'error',
      code,
      elementId: id,
      fieldPath,
      message: `${fieldPath} · ${code}`,
      suggestion: '请按 v1 米制契约核对字段及引用',
    });
  const d = record(input) ? input : {};
  if (d.schemaVersion !== 1) {
    fail('schemaVersion', 'VERSION');
  }
  if (d.unit !== 'm') {
    fail('unit', 'UNIT');
  }
  validateRows(d, fail);
  if (diagnostics.length) {
    return { ok: false, diagnostics };
  }
  const doc = input as BuildingDocument;
  validateOpenings(doc, fail);
  return diagnostics.length
    ? { ok: false, diagnostics }
    : { ok: true, document: structuredClone(doc), diagnostics };
};
export const resolveParts = (document: BuildingDocument): ResolvedPart[] => {
  const result = validateBuilding(document);
  if (!result.ok) {
    throw new Error(JSON.stringify(result.diagnostics));
  }
  const { elements } = result.document;
  return elements.map((item): ResolvedPart => {
    if (item.kind === 'wall') {
      return {
        ...item,
        doors: elements.filter((e): e is Opening =>
          (e.kind === 'door' || e.kind === 'window') && e.wallId === item.id),
      };
    }
    if (item.kind !== 'door' && item.kind !== 'window') {
      return item;
    }
    const w = elements.find((e): e is StraightWall => e.kind === 'wall' && e.id === item.wallId);
    const run = straightRun(w, item.segment);
    const a = [run.a.x, 0, run.a.y];
    const b = [run.b.x, 0, run.b.y];
    const t = (item.offset + item.width / 2) / run.length;
    const x = a[0] + t * (b[0] - a[0]);
    const z = a[2] + t * (b[2] - a[2]);
    const angle = w.rotation[1];
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    return {
      ...item,
      position: [
        w.position[0] + x * c + z * s,
        w.position[1] + item.sill,
        w.position[2] - x * s + z * c,
      ],
      rotation: [0, angle - Math.atan2(b[2] - a[2], b[0] - a[0]), 0],
    };
  });
};
