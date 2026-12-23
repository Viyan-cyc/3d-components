import {
  closeSync, fstatSync, openSync, readSync, mkdirSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { surveyCandidate } from '../../src/cad/recipe.mjs';
import { readModel } from './read-model.mjs';
import { normalizeDrawing } from '../../src/cad/normalize.ts';
import { overlay } from '../../src/cad/overlay.ts';
import { reconstruct } from '../../src/cad/reconstruct.ts';

const [cmd, input, flag, out, opt, optionsPath, ...extra] = process.argv.slice(2);
if (
  !['convert', 'preview', 'survey'].includes(cmd) ||
  (cmd === 'survey' && !optionsPath) ||
  !input ||
  flag !== '--out' ||
  !out ||
  extra.length ||
  (opt !== undefined && (opt !== '--options' || !optionsPath))
) {
  process.stderr.write('convert <input.dxf> --out <new-directory> [--options <options.json>]');
  process.exit(4);
}
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function bounded(path, limit) {
  const fd = openSync(path, 'r');
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) {
      throw Object.assign(Error('输入不是普通文件或超限'), { code: 'LIMIT_EXCEEDED', ref: 'input' });
    }
    const buf = Buffer.alloc(stat.size);
    let n = 0;
    while (n < buf.length) {
      const chunk = readSync(fd, buf, n, buf.length - n, n);
      if (!chunk) {
        throw Error('读取中断');
      }
      n += chunk;
    }
    return buf;
  } finally {
    closeSync(fd);
  }
}
function save(name, data) {
  writeFileSync(join(out, name), typeof data === 'string' ? data : `${JSON.stringify(data, null, 2) }\n`, { flag: 'wx' });
}
try {
  mkdirSync(out);
} catch {
  process.stderr.write('要求未使用的输出目录，父目录必须存在');
  process.exit(4);
}
const report = {
  version: 1,
  toolVersion: '0.2.0-preview',
  status: 'failed',
  inputSha256: null,
  optionsSha256: null,
  unit: null,
  transforms: {},
  entities: {
    total: 0, used: 0, ignored: 0, unresolved: 0,
  },
  assumptions: [],
  issues: [],
};
try {
  const bytes = bounded(input, 16 * 1024 * 1024);
  report.inputSha256 = sha(bytes);
  const raw = optionsPath ? bounded(optionsPath, 1024 * 1024) : Buffer.from('{"version":1}');
  report.optionsSha256 = sha(raw);
  const options = JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(raw));
  const drawing = readModel(bytes);
  report.parser = drawing.parser;
  const plan = normalizeDrawing(drawing, cmd === 'survey' ? { version: 1 } : options);
  const { shapes, scale, unresolved } = plan;
  const ignored = shapes.filter((p) => p.ignored).length;
  const preview = overlay(plan);
  Object.assign(report, {
    status: 'needs-confirmation',
    unit: options.unit ?? drawing.unit,
    headerUnit: drawing.unit,
    unitCode: drawing.unitCode,
    metresPerUnit: scale,
    transforms: plan.transform ? { model: plan.transform } : {},
    layers: plan.layers,
    levels: options.levels ?? [],
    excluded: options.ignoreLayers ?? [],
    entities: {
      total: shapes.length + unresolved, used: shapes.length - ignored, ignored, unresolved,
    },
    assumptions: ['模型空间 XY 映射至 XZ，北向为负 Z。', '标高仅来自选项，未推断楼层。'],
    issues: [
      ...plan.issues,
      {
        code: 'PREVIEW_ONLY',
        severity: 'blocking',
        refs: ['model'],
        reason: '仅供核对坐标与图层，未重建建筑',
        action: '审阅叠图，必要时修正比例后另存',
      },
    ],
  });
  save('overlay.svg', preview);
  save('sources.json', shapes);
  save('drawing.json', { ...drawing, blocks: Object.fromEntries(drawing.blocks) });
  if (cmd === 'survey') {
    const { candidate, trace } = surveyCandidate(shapes, report, options);
    save('candidate.json', candidate);
    save('trace.json', trace);
    report.assumptions.push(...trace.assumptions);
    report.issues[report.issues.length - 1] = {
      code: 'SURVEY_DRAFT', severity: 'blocking', refs: ['model'], reason: '展示草案，层高与标高未经测量，几何和开口未独立校验', action: '核对来源和所有假设后另行确认',
    };
    process.exitCode = 2;
  } else if (cmd === 'convert' && options.layerMap && options.levels?.length && options.id) {
    const result = reconstruct(plan, { ...options, inputSha256: report.inputSha256, optionsSha256: report.optionsSha256 });
    Object.assign(report, result.report);
    if (result.exit === 0) {
      save('object-sources.json', result.sources);
      save('building.json', result.building);
    }
    process.exitCode = result.exit;
  } else {
    if (cmd === 'convert') {
      report.issues[report.issues.length - 1] = {
        code: 'OPTIONS_REQUIRED',
        severity: 'blocking',
        refs: ['options'],
        reason: '缺少图层、楼层或项目标识',
        action: '确认图层用途、比例、标高、墙厚和门窗高度后另存选项',
      };
    }
    process.exitCode = 2;
  }
} catch (e) {
  const code = e instanceof SyntaxError ? 'INVALID_OPTIONS' : (e.code ?? 'READ_FAILED');
  const unsupported = [
    'BINARY_DXF',
    'ENCODING',
    'VERSION_UNSUPPORTED',
    'XREF_UNSUPPORTED',
    'LIMIT_EXCEEDED',
  ].includes(code);
  report.status = unsupported ? 'unsupported' : 'failed';
  report.issues = [
    {
      code,
      severity: 'blocking',
      refs: [e.ref ?? 'input'],
      reason: e.ref ? e.message : '无法读取数据或选项',
      action: '核对文件、实体引用、限制及编码',
    },
  ];
  process.exitCode = unsupported ? 3 : 4;
}
report.toolVersion = '0.7.0';
save('report.json', report);
