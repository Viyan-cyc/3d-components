export const defaults = {
  mode: 'gradient' as 'gradient' | 'step',
  duration: 1.6,
  maxRadius: 9.6,
  opacity: 1,
  dynamic: true,
  particles: true,
};
export type Params = typeof defaults;
export const ranges = {
  duration: ['扩散时长', 0.5, 6, 0.1, '秒'],
  maxRadius: ['覆盖半径', Number.MIN_VALUE, Number.MAX_VALUE, 0.1, '米'],
  opacity: ['热力层不透明度', 0, 1, 0.01, ''],
} as const;
export const validate = (v: Params) => {
  if (
    !v ||
    !['gradient', 'step'].includes(v.mode) ||
    typeof v.dynamic !== 'boolean' ||
    typeof v.particles !== 'boolean'
  ) {
    throw Error('参数不符');
  }
  for (const k of Object.keys(ranges) as (keyof typeof ranges)[]) {
    const [, lo, hi] = ranges[k];
    if (!Number.isFinite(v[k]) || v[k] < lo || v[k] > hi) {
      throw Error(k);
    }
  }
  return { ...v };
};
