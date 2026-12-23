import type { Unit } from './contracts';

export type Pair = [number, string];
export interface Entity {
  type: string;
  line: number;
  fields: Pair[];
  vertices?: Entity[];
}
export interface Drawing {
  unit: Unit | null;
  unitCode: number;
  layers: string[];
  blocks: Map<string, { header: Entity; items: Entity[] }>;
  entities: Entity[];
  limits: typeof defaults;
}
export const defaults = {
  bytes: 16 * 1024 * 1024,
  lineBytes: 65536,
  entities: 100000,
  expanded: 250000,
  depth: 16,
  pairs: 1500000,
};
export function fail(code: string, ref: string | number, reason: string): never {
  throw Object.assign(new Error(reason), { code, ref: String(ref) });
}
export function readDxf(bytes: Uint8Array, limits: Partial<typeof defaults> = {}): Drawing {
  const cap = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
    const v = limits[key] ?? defaults[key];
    if (!Number.isSafeInteger(v) || v < 1 || v > defaults[key]) {
      fail('INVALID_LIMIT', key, '限制值无效');
    }
    cap[key] = v;
  }
  if (bytes.length > cap.bytes) {
    fail('LIMIT_EXCEEDED', 'bytes', '文件过大');
  }
  if (new TextDecoder().decode(bytes.subarray(0, 18)).startsWith('AutoCAD Binary DXF')) {
    fail('BINARY_DXF', 'input', '仅支持文本 DXF');
  }
  let width = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 10 || bytes[i] === 13) {
      width = 0;
    } else if (++width > cap.lineBytes) {
      fail('LIMIT_EXCEEDED', i, '单行过长');
    }
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return fail('ENCODING', 'input', '请转为 UTF-8');
  }
  if (text.includes('\0')) {
    fail('BINARY_DXF', 'input', '含二进制内容');
  }
  const records: Entity[] = [];
  let line = 0;
  let count = 0;
  let code = -1;
  for (const match of text.matchAll(/([^\r\n]*)(?:\r\n|\r|\n|$)/g)) {
    if (match[0] === '') {
      break;
    }
    const value = match[1].trim();
    line++;
    if (line > cap.pairs * 2) {
      fail('LIMIT_EXCEEDED', line, '组码过多');
    }
    if (line % 2) {
      if (!/^\d{1,4}$/.test(value)) {
        fail('MALFORMED', line, '组码无效');
      }
      code = Number(value);
    } else if (code === 0) {
      if (!value) {
        fail('MALFORMED', line, '实体类型为空');
      }
      if (
        !['SECTION', 'ENDSEC', 'EOF', 'BLOCK', 'ENDBLK', 'SEQEND'].includes(value) &&
        ++count > cap.entities
      ) {
        fail('LIMIT_EXCEEDED', line, '原始实体过多');
      }
      records.push({ type: value, line: line - 1, fields: [] });
    } else if (code !== 999) {
      const current = records[records.length - 1];
      if (!current) {
        fail('MALFORMED', line, '缺少段头');
      }
      current.fields.push([code, value]);
    }
  }
  const eof = records.pop();
  if (line % 2 || eof?.type !== 'EOF' || eof.fields.length) {
    fail('MALFORMED', line, '文件截断或缺少 EOF');
  }
  const drawing: Drawing = {
    unit: null,
    unitCode: 0,
    layers: [],
    entities: [],
    blocks: new Map(),
    limits: cap,
  };
  const seen = new Set<string>();
  let section = '';
  let block: string | undefined;
  let poly: Entity | undefined;
  for (const rec of records) {
    const { type, fields, line: at } = rec;
    const name = fields.find(([k]) => k === 2)?.[1] ?? '';
    if (type === 'EOF') {
      fail('MALFORMED', at, '重复 EOF');
    }
    if (type === 'SECTION') {
      if (section || !name || seen.has(name)) {
        fail('MALFORMED', at, '段名缺失、重复或嵌套');
      }
      seen.add(name);
      section = name;
      if (section === 'HEADER') {
        const variable = (key: string) => {
          const i = fields.findIndex(([k, v]) => k === 9 && v === key);
          return i < 0 ? undefined : fields[i + 1]?.[1];
        };
        if (variable('$ACADVER') !== 'AC1015') {
          fail('VERSION_UNSUPPORTED', at, '仅支持 AC1015');
        }
        const unit = variable('$INSUNITS') ?? '0';
        if (!/^\d+$/.test(unit)) {
          fail('MALFORMED', at, '单位组码无效');
        }
        drawing.unitCode = Number(unit);
        drawing.unit =
          new Map<number, Unit>([
            [1, 'in'],
            [2, 'ft'],
            [4, 'mm'],
            [5, 'cm'],
            [6, 'm'],
          ]).get(drawing.unitCode) ?? null;
      }
    } else if (!section) {
      fail('MALFORMED', at, '实体位于段外');
    } else if (type === 'ENDSEC') {
      if (block || poly) {
        fail('MALFORMED', at, '块或多段线未闭合');
      }
      section = '';
    } else if (section === 'TABLES' && type === 'LAYER') {
      drawing.layers.push(name);
    } else if (section === 'BLOCKS' || section === 'ENTITIES') {
      if (poly) {
        if (type === 'SEQEND') {
          poly = undefined;
        } else if (type === 'VERTEX') {
          if (!poly.vertices) {
            fail('MALFORMED', at, '缺少多段线头');
          }
          poly.vertices.push(rec);
        } else {
          fail('MALFORMED', at, '缺少 SEQEND');
        }
      } else if (type === 'BLOCK' && section === 'BLOCKS') {
        if (block) {
          fail('MALFORMED', at, '块定义不能嵌套');
        }
        block = name.toUpperCase();
        if (!block || drawing.blocks.has(block) || drawing.blocks.size >= cap.entities) {
          fail('MALFORMED', at, '无效块名或重复块');
        }
        if (fields.some(([k, v]) => k === 1 && v) || Number(fields.find(([k]) => k === 70)?.[1]) & 12) {
          fail('XREF_UNSUPPORTED', at, '不载入外部参照');
        }
        drawing.blocks.set(block, { header: rec, items: [] });
      } else if (type === 'ENDBLK' && block) {
        block = undefined;
      } else {
        if (section === 'BLOCKS' && !block) {
          fail('MALFORMED', at, '块外实体');
        }
        const target = block ? drawing.blocks.get(block)?.items : drawing.entities;
        if (!target) {
          fail('MALFORMED', at, '找不到当前块');
        }
        target.push(rec);
        if (type === 'POLYLINE') {
          poly = rec;
          poly.vertices = [];
        }
      }
    }
  }
  if (section || !seen.has('ENTITIES') || !seen.has('HEADER')) {
    fail('MALFORMED', line, '缺少完整 HEADER 或 ENTITIES');
  }
  return drawing;
}
