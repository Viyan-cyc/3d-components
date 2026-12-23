import { readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

export const summarizeLint = (results) => {
  const counts = new Map();
  for (const { filePath, messages } of results) {
    const file = relative(process.cwd(), filePath).replaceAll('\\', '/');
    for (const message of messages) {
      const severity = message.severity === 2 ? 'error' : 'warning';
      const key = JSON.stringify([file, message.ruleId ?? 'fatal', severity]);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return Array.from(counts, ([key, count]) => {
    const [file, rule, severity] = JSON.parse(key);
    return {
      file, rule, severity, count,
    };
  });
};

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [, , input, output, baseline] = process.argv;
  if (!input || !output) {
    throw Error('Usage: npm run lint:report -- eslint.json report.json [previous-report.json]');
  }
  const load = (file) => JSON.parse(readFileSync(file, 'utf8'));
  const current = summarizeLint(load(input));
  const key = (row) => JSON.stringify([row.file, row.rule, row.severity]);
  const previous = new Map((baseline ? load(baseline) : []).map((row) => [key(row), row]));
  for (const row of current) {
    if (baseline) {
      row.delta = row.count - (previous.get(key(row))?.count ?? 0);
    }
    previous.delete(key(row));
  }
  for (const row of previous.values()) {
    current.push({ ...row, count: 0, delta: -row.count });
  }
  writeFileSync(output, `${JSON.stringify(current, null, 2) }\n`);
}
