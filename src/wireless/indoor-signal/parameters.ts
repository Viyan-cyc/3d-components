export const controls = [
  {
    key: 'view', label: '渐变 / 五档 / 粒子波', min: 0, max: 2, step: 1, unit: '0–2',
  },
  {
    key: 'loss', label: '单墙损耗', min: 0, max: 1, step: 0.01, unit: '比例',
  },
  {
    key: 'range', label: '覆盖半径', min: 2, max: 15, step: 0.1, unit: 'm',
  },
  {
    key: 'duration', label: '扩散时长', min: 0.5, max: 6, step: 0.1, unit: 's',
  },
  {
    key: 'opacity', label: '覆盖透明度', min: 0, max: 1, step: 0.01, unit: '比例',
  },
  {
    key: 'speed', label: '波速', min: 0.5, max: 3, step: 0.01, unit: 'm/s',
  },
  {
    key: 'period', label: '周期', min: 0.5, max: 3, step: 0.01, unit: 's',
  },
  {
    key: 'height', label: '传播高度', min: 0.1, max: 2, step: 0.1, unit: 'm',
  },
  {
    key: 'density', label: '每环粒子', min: 60, max: 600, step: 1, unit: '个',
  },
  {
    key: 'size', label: '粒径', min: 0.01, max: 0.08, step: 0.001, unit: 'm',
  },
].map((c) => ({ ...c, type: 'range' }));
export const defaults = {
  view: 0,
  loss: 0.51,
  range: 6,
  duration: 1.6,
  opacity: 1,
  speed: 1.12,
  period: 1.52,
  height: 1,
  density: 300,
  size: 0.022,
};
export const normalize = (input: Partial<typeof defaults>) => {
  const result = { ...defaults, ...input };
  for (const c of controls) {
    const v = result[c.key as keyof typeof result];
    if (!Number.isFinite(v) || v < c.min || v > c.max || (c.step === 1 && !Number.isInteger(v))) {
      throw new RangeError(c.key);
    }
  }
  return result;
};
