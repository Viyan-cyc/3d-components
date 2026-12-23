import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, readFileSync, writeFileSync, statSync, rmSync, existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaults, fail } from '../../src/cad/read-dxf.ts';

function preflight(bytes) {
  if (bytes.length > defaults.bytes) {
    fail('LIMIT_EXCEEDED', 'input', '文件过大');
  }
  if (bytes.includes(0) || bytes.subarray(0, 18).toString().startsWith('AutoCAD Binary DXF')) {
    fail('BINARY_DXF', 'input', '仅支持文本 DXF');
  }
  let count = 0; let lines = 0; let code; let format; let versionNext = false; let last;
  for (const [line] of bytes.toString('latin1').matchAll(/[^\r\n]*(?:\r\n|\r|\n|$)/g)) {
    if (!line) {
      break;
    }
    if (++lines > defaults.pairs * 2 || line.replace(/[\r\n]+$/, '').length > defaults.lineBytes) {
      fail('LIMIT_EXCEEDED', lines, '行或组码超限');
    }
    const value = line.trim();
    if (lines % 2) {
      if (!/^\d{1,4}$/.test(value)) {
        fail('MALFORMED', lines, '组码无效');
      }
      code = Number(value);
    } else {
      if (versionNext && code === 1 && !format) {
        format = value;
      }
      versionNext = code === 9 && value === '$ACADVER';
      if (code === 0) {
        if (++count > defaults.entities) {
          fail('LIMIT_EXCEEDED', lines, '记录数量超限');
        }
        last = value;
      }
    }
  }
  if (lines % 2 || last !== 'EOF') {
    fail('MALFORMED', 'input', '文件截断或缺少 EOF');
  }
  if (!['AC1015', 'AC1032'].includes(format)) {
    fail('VERSION_UNSUPPORTED', 'input', '仅验证 AC1015 与 AC1032');
  }
  return format;
}
export function readModel(bytes) {
  const format = preflight(bytes);
  const here = dirname(fileURLToPath(import.meta.url));
  const script = existsSync(join(here, 'read_model.py')) ? join(here, 'read_model.py') : join(here, 'python', 'read_model.py');
  const temp = mkdtempSync(join(tmpdir(), 'cad-model-'));
  try {
    const source = join(temp, 'original.dxf'); const out = join(temp, 'model.json');
    writeFileSync(source, bytes, { flag: 'wx' });
    const result = spawnSync(
      process.env.SCENE3D_CAD_PYTHON || 'python', ['-I', '-X', 'utf8', script, source, out],
      {
        windowsHide: true, timeout: 50000, maxBuffer: 65536, encoding: 'utf8', cwd: temp,
      },
    );
    if (result.error) {
      fail(result.error.code === 'ETIMEDOUT' ? 'CAD_TIMEOUT' : 'PYTHON_MISSING', 'runtime', result.error.message);
    }
    if (result.status !== 0) {
      const reason = (result.stderr || '读取失败').slice(-350);
      const code = /\b(XREF_UNSUPPORTED|MISSING_BLOCK|BLOCK_CYCLE|LIMIT_EXCEEDED|CAD_IMPORT)\b/.exec(reason)?.[1];
      fail(code || (/ModuleNotFoundError/.test(reason) ? 'CAD_IMPORT' : 'MALFORMED'), 'input', reason);
    }
    if (statSync(out).size > 128 * 1024 * 1024) {
      fail('LIMIT_EXCEEDED', 'output', '中间模型过大');
    }
    const data = JSON.parse(readFileSync(out, 'utf8'));
    if (data.version !== 1 || data.parser?.format !== format || data.parser.version !== '1.4.5' ||
       data.entities.length !== data.parser.modelEntities || data.entities.length > defaults.entities ||
       !Number.isSafeInteger(data.unitCode) || data.unitCode < 0) {
      fail('MALFORMED', 'model', '读取契约不一致');
    }
    const blocks = new Map(data.blocks);
    if (blocks.size !== data.blocks.length) {
      fail('MALFORMED', 'model', '重复块定义');
    }
    const unit = ({
      1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm',
    })[data.unitCode] ?? null;
    return {
      ...data, blocks, unit, limits: { ...defaults },
    };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
