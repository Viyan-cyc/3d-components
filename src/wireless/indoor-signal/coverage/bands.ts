const OUTER_SPEED_RATIO = 0.12;
const bandPhase = (ai: number, band: number, seed: number) => {
  const v = Math.sin((ai + 1) * 12.9898 + band * 78.233 + seed * 37.719) * 43758.5453;
  return (v - Math.floor(v)) * Math.PI * 2;
};

// 由内向外依次穿过的档位边界
export const BAND_RSSI_INNER = [-55, -65, -75, -85];
// 每个轮廓的角度采样数
export const BAND_POINTS = 240;
export const getSpeedRatio = (bandIdx: number) => {
  // 0 → 最外, 1 → 最内
  const t = bandIdx / 4;
  return OUTER_SPEED_RATIO + t * t * (1 - OUTER_SPEED_RATIO);
};

/* 为第 ai 个 AP 预生成一次稳定的大尺度形状噪声（不再每帧重算，避免闪烁） */
export const generateBaseNoise = (ai: number) => {
  const arr = new Float32Array(BAND_POINTS);
  const p1 = bandPhase(ai, 0, 101);
  const p2 = bandPhase(ai, 0, 102);
  const p3 = bandPhase(ai, 0, 103);
  const p4 = bandPhase(ai, 0, 104);
  const p5 = bandPhase(ai, 0, 105);
  for (let k = 0; k < BAND_POINTS; k++) {
    const ang = (k / BAND_POINTS) * Math.PI * 2;
    arr[k] =
      Math.sin(ang * 5 + p1) * 0.45 +
      Math.sin(ang * 9 + p2) * 0.3 +
      Math.sin(ang * 14 + p3) * 0.18 +
      Math.cos(ang * 7 + p4) * 0.22 +
      Math.cos(ang * 11 + p5) * 0.15;
  }
  return arr;
};

/* 每个 band 独立的 3 相位组，固定不变 —— 保证不同档的波纹彼此错位 */
export const generateLayerPhases = (ai: number) => {
  const arr = [];
  for (let i = 0; i < 5; i++) {
    arr.push({
      p1: bandPhase(ai, i + 1, 201),
      p2: bandPhase(ai, i + 1, 202),
      p3: bandPhase(ai, i + 1, 203),
    });
  }
  return arr;
};

/* 根据当前 AP 集合重建噪声缓存；返回值和 generateBaseNoise 结构匹配 */
export const rebuildApNoiseCache = (apsCount: number) => {
  const cache = [];
  for (let ai = 0; ai < apsCount; ai++) {
    cache.push({
      baseNoise: generateBaseNoise(ai),
      layerPhases: generateLayerPhases(ai),
    });
  }
  return cache;
};
