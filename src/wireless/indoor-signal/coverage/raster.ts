/* eslint-disable no-continue -- Reject non-intersecting samples early in the original numeric loops. */
import { gradientField } from './gradient';
import {
  BAND_RSSI_INNER, BAND_POINTS, getSpeedRatio, rebuildApNoiseCache,
} from './bands';
import type { RasterPlan, Point } from './field';
import type { Params } from './parameters';
export type Raster = ReturnType<typeof createPlanRaster>;

export const createPlanRaster = (
  data: RasterPlan,
  options: Params,
  stageScale: number,
  sample: (x: number, z: number) => number,
) => { // eslint-disable-line max-lines-per-function -- Preserve the original raster API and closure.
  const { rooms: ROOMS, width: W, height: H } = data;
  const router = data.aps[0];
  const unit = data.unitsPerMeter;
  const params = { ...options, maxRadius: options.maxRadius * data.unitsPerMeter };
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const genParticleCap = () => stageScale < 0.5 ? 0.6 : 1;
  const genParticleScale = () => stageScale < 0.5 ? 1.45 : 1;
  const hash01 = (v: number) => {
    const s = Math.sin(v * 12.9898) * 43758.5453;
    return s - Math.floor(s);
  };
  const UI = { stepDynamic: params.dynamic, colorMode: params.mode, showIsoLines: false };
  const proj = (x: number, y: number) => [x, y, 1];
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const heatCtx = canvas.getContext('2d');
  const roomAt = (x: number, y: number) => {
    for (let i = 0; i < ROOMS.length; i++) {
      const ring = ROOMS[i].ring;
      let hit = false;
      for (let j = 0, k = ring.length - 1; j < ring.length; k = j++) {
        const a = ring[j];
        const b = ring[k];
        if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
          hit = !hit;
        }
      }
      if (hit) {
        return i;
      }
    }
    return -1;
  };
  const STEPS = [
    {
      key: 'weak', label: '弱', rssiMax: -85, color: '#D32F2F',
    },
    {
      key: 'poor', label: '较差', rssiMax: -75, color: '#F57C00',
    },
    {
      key: 'mid', label: '中', rssiMax: -65, color: '#FBC02D',
    },
    {
      key: 'good', label: '良', rssiMax: -55, color: '#AED581',
    },
    {
      key: 'strong', label: '强', rssiMax: Infinity, color: '#7CB342',
    },
  ];
  const STEP_COLORS = STEPS.map((s) => s.color);

  /* 预解析为 RGB，便于档内微渐变做亮度微调 */
  const STEP_COLORS_RGB = STEP_COLORS.map((c) => [
    parseInt(c.slice(1, 3), 16),
    parseInt(c.slice(3, 5), 16),
    parseInt(c.slice(5, 7), 16),
  ]);

  /* 每档的 RSSI 下限，用于计算该格在档内的相对位置 [0,1] */
  const STEP_BAND_RSSI_BASE = [-95, -85, -75, -65, -55];

  /* 连续渐变色标：弱(红) → 中(黄) → 强(绿) */
  const rampContinuous = (t: number): [number, number, number] => {
  // 调整色标：压缩中间过渡色（黄），拉长两端纯区（红/绿）

    // 用户需求 — 信号最强核心区绿色占比拉长，信号最差远端红色占比拉长，

    // 减少过渡色区域占比，强弱区更加鲜明。

    // 红纯区 25% + 过渡 35% + 绿纯区 40% = 65% 纯单色，35% 过渡

    if (t < 0.25) {
      /* 纯红 #D32F2F（最差区，固定不变） */
      return [211, 47, 47];
    } else if (t < 0.4) {
      /* 红 → 黄（窄过渡，15%） */
      const k = (t - 0.25) / 0.15;
      return [
        Math.round(211 + (251 - 211) * k),
        Math.round(47 + (192 - 47) * k),
        Math.round(47 + (45 - 47) * k),
      ];
    } else if (t < 0.6) {
      /* 黄 → 绿（窄过渡，20%） */
      const k = (t - 0.4) / 0.2;
      return [
        Math.round(251 + (124 - 251) * k),
        Math.round(192 + (179 - 192) * k),
        Math.round(45 + (66 - 45) * k),
      ];
    }

    /* 纯绿 #7CB342（最强区，固定不变） */
    return [124, 179, 66];
  };

  /* RSSI -> 分档索引（0~4） */
  const stepOf = (rssi: number) => {
    for (let i = 0; i < STEPS.length; i++) {
      if (rssi < STEPS[i].rssiMax) {
        return i;
      }
    }
    return STEPS.length - 1;
  };
  const CELL = 5;
  const GW = Math.ceil(W / CELL);
  const GH = Math.ceil(H / CELL);
  const lowHeat = document.createElement('canvas');
  lowHeat.width = GW;
  lowHeat.height = GH;
  const lowCtx = lowHeat.getContext('2d');
  const heatPlan = document.createElement('canvas');
  heatPlan.width = W;
  heatPlan.height = H;
  const heatPlanCtx = heatPlan.getContext('2d');

  /* 分档模式专用离屏：用来做"多 AP 合并 + destination-out 挖洞" */
  const stepOff = document.createElement('canvas');
  stepOff.width = W;
  stepOff.height = H;
  const stepOffCtx = stepOff.getContext('2d');

  const interior = new Uint8Array(GW * GH);
  let interiorCount = 0;

  /* 仿真网格同时存 RSSI 值（dBm），-140 表示无覆盖/室外 */
  const rssiGrid = new Float32Array(GW * GH);

  /* 各格归一化信号强度（0~1，已含穿墙衰减），供粒子流场使用 */
  const sGrid = new Float32Array(GW * GH);
  const stepGrid = new Uint8Array(GW * GH);

  const buildMask = () => {
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const inside = roomAt(gx * CELL + CELL / 2, gy * CELL + CELL / 2) !== -1;
        interior[gy * GW + gx] = inside ? 1 : 0;
        if (inside) {
          interiorCount++;
        }
      }
    }
  };

  // 热力显示范围 = 各房间地板矩形的并集。所有热力层共用同一条硬边界，

  // 墙内地板仍可铺满，但绝不向墙体外围补色。

  const clipHeatToRooms = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    for (const { ring } of ROOMS) {
      ctx.moveTo(ring[0].x, ring[0].y);
      for (let i = 1; i < ring.length; i++) {
        ctx.lineTo(ring[i].x, ring[i].y);
      }
      ctx.closePath();
    }
    ctx.clip();
  };
  const sToRssi = (s: number) => {
    if (s <= 0.015) {
      return -140;
    }
    return Math.round(-100 + s * 70);
  };

  let coverage = 0;

  /* 每房间平均 RSSI（dBm） */
  const roomAvgRssi = new Float32Array(ROOMS.length).fill(-140);
  const apSignalAt = (x: number, y: number) =>
    sample((x - data.center.x) / data.unitsPerMeter, (y - data.center.y) / data.unitsPerMeter);
  const computeHeat = () => {
    const img = lowCtx.createImageData(GW, GH);
    const pixels = img.data;

    const display =
      UI.colorMode === 'gradient' ? gradientField(unit, GW, GH, CELL, interior, roomAt, apSignalAt) : null;
    let covered = 0;

    /* 先算 RSSI 网格 */
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const idx = gy * GW + gx;
        if (!interior[idx]) {
          rssiGrid[idx] = -140;
          stepGrid[idx] = 0;
          continue;
        }

        const cx = gx * CELL + CELL / 2;
        const cy = gy * CELL + CELL / 2;

        let bestS = apSignalAt(cx, cy);
        const bestRssi = sToRssi(bestS);

        rssiGrid[idx] = bestRssi;
        sGrid[idx] = bestS;
        stepGrid[idx] = stepOf(bestRssi);
        if (bestRssi > -85) {
          covered++;
        }

        if (display) {
          bestS = display[idx]!;
          if (bestS <= 0.015) {
            /* 无覆盖盲区：统一用最弱档红色标出 */
            pixels[idx * 4] = 211;
            pixels[idx * 4 + 1] = 47;
            pixels[idx * 4 + 2] = 47;
            pixels[idx * 4 + 3] = 210;
            continue;
          }
          const [r, g, b] = rampContinuous(bestS);
          pixels[idx * 4] = r;
          pixels[idx * 4 + 1] = g;
          pixels[idx * 4 + 2] = b;
          // Blend to the blind-zone opacity within the pure red range only.

          const alpha = Math.min(246, 170 + bestS * 76);
          pixels[idx * 4 + 3] = 210 + (alpha - 210) * smoothstep(0.015, 0.24, bestS);
        } else {
        // 分档模式：离散分档色 + 档内微渐变（按 RSSI 在档内的位置做亮度微调）

          // 严禁跨档连续平滑 —— 边界由 stepGrid 严格离散划分

          const st = stepGrid[idx];
          const col = STEP_COLORS_RGB[st];
          // 档内位置 [0,1]：该格 RSSI 相对档下限的比例

          const baseRssi = STEP_BAND_RSSI_BASE[st];
          const bandWidth = 10;
          const pos = Math.min(1, Math.max(0, (bestRssi - baseRssi) / bandWidth));
          // 档内亮度微调：档底略暗 (0.90)，档顶略亮 (1.08)，幅度克制

          const bright = 0.9 + pos * 0.18;
          pixels[idx * 4] = Math.round(Math.min(255, col[0] * bright));
          pixels[idx * 4 + 1] = Math.round(Math.min(255, col[1] * bright));
          pixels[idx * 4 + 2] = Math.round(Math.min(255, col[2] * bright));
          pixels[idx * 4 + 3] = 200;
        }
      }
    }
    lowCtx.putImageData(img, 0, 0);
    coverage = covered / interiorCount;

    /* 每房间平均 RSSI（只算室内格） */
    const sums = new Float64Array(ROOMS.length);
    const cnts = new Uint32Array(ROOMS.length);
    for (let idx = 0; idx < GW * GH; idx++) {
      if (!interior[idx]) {
        continue;
      }
      const gy = (idx / GW) | 0;
      const gx = idx - gy * GW;
      const r = roomAt(gx * CELL + CELL / 2, gy * CELL + CELL / 2);
      if (r < 0) {
        continue;
      }
      sums[r] += rssiGrid[idx];
      cnts[r]++;
    }
    for (let i = 0; i < ROOMS.length; i++) {
      roomAvgRssi[i] = cnts[i] > 0 ? sums[i] / cnts[i] : -140;
    }
  };
  const waveParams = {
    // 轮廓自然形变幅度上限（像素）
    amplitude: 12,
    // 时间相位倍率（越小越平缓）
    speed: 1,
  };

  /* 内快外慢递减比例：最外层速度 = 最内层 × OUTER_SPEED_RATIO */

  /* 最内层基准角频率（外层会按 ratio 同步降低，波浪更宽缓） */
  const INNER_FREQS = [5, 9, 14];
  // 填充透明度：让家具透出
  const BAND_ALPHA = 0.78;

  type Ray = { ap: Point; rays: Float32Array };
  let bandGeoCache: { sig: string; aps: Point[]; geo: Ray[] } | null = null;
  let apNoiseCache: ReturnType<typeof rebuildApNoiseCache> = [];
  const bandGeoSig = () => [params.maxRadius, interiorCount, router.x, router.y].join('#');

  const computeBandGeo = () => {
    const sig = bandGeoSig();
    if (bandGeoCache && bandGeoCache.sig === sig) {
      return bandGeoCache;
    }

    const aps = [router];
    const raysByAp = [];
    const STEP_LEN = CELL * 0.9;

    for (const ap of aps) {
      const rays = new Float32Array(BAND_POINTS * 5);
      for (let k = 0; k < BAND_POINTS; k++) {
        const ang = (k / BAND_POINTS) * Math.PI * 2;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const edges = [
          params.maxRadius,
          params.maxRadius,
          params.maxRadius,
          params.maxRadius,
          params.maxRadius,
        // R0..R4
        ];
        // 0→R4(-55) 1→R3(-65) 2→R2(-75) 3→R1(-85)
        let edgeIdx = 0;
        for (let d = STEP_LEN; d <= params.maxRadius; d += STEP_LEN) {
          const x = ap.x + dx * d;
          const y = ap.y + dy * d;
          const s = apSignalAt(x, y);
          const rssi = -100 + s * 70;

          while (edgeIdx < 4 && rssi < BAND_RSSI_INNER[edgeIdx]) {
            edges[4 - edgeIdx] = d;
            edgeIdx++;
          }

          /* 覆盖外缘：s 掉到 0.015 以下即视为无覆盖 */
          if (edgeIdx === 4 && s <= 0.015) {
            edges[0] = d;
            edgeIdx = 5;
            break;
          }
        }

        /* 该方向完全无覆盖 → 全部标记 -1（绘制时按邻居插值补齐，避免轮廓断裂） */
        if (edgeIdx === 0) {
          for (let i = 0; i < 5; i++) {
            rays[k * 5 + i] = -1;
          }
          continue;
        }

        /* 保证严格嵌套：R0 ≥ R1 ≥ R2 ≥ R3 ≥ R4 */
        for (let i = 1; i < 5; i++) {
          if (edges[i] > edges[i - 1]) {
            edges[i] = edges[i - 1]!;
          }
        }

        for (let i = 0; i < 5; i++) {
          rays[k * 5 + i] = edges[i]!;
        }
      }
      // Apply the same periodic kernel to every band, preserving nested radii.

      // Cache once per geometry change, leaving the time-dependent phases intact.

      const sigma = (BAND_POINTS * 12) / 360;
      const extent = Math.ceil(3 * sigma);
      const weights = Array.from({ length: extent * 2 + 1 }, (_, j) =>
        Math.exp(-0.5 * ((j - extent) / sigma) ** 2));
      const smooth = new Float32Array(rays.length);
      for (let k = 0; k < BAND_POINTS; k++) {
        for (let band = 0; band < 5; band++) {
          let sum = 0;
          let total = 0;
          for (let j = 0; j < weights.length; j++) {
            const idx = (k + j - extent + BAND_POINTS) % BAND_POINTS;
            const value = rays[idx * 5 + band];
            if (value < 0) {
              continue;
            }
            sum += weights[j] * value;
            total += weights[j];
          }
          smooth[k * 5 + band] = total ? sum / total : -1;
        }
      }
      raysByAp.push({ ap, rays: smooth });
    }

    bandGeoCache = { sig, aps, geo: raysByAp };

    /* AP 集合变了，噪声缓存也得跟着重建（形状/相位都换新） */
    apNoiseCache = rebuildApNoiseCache(aps.length);
    return bandGeoCache;
  };

  /* 稳定伪随机相位（同一 AP/档位每帧一致，避免闪烁） */
  // eslint-disable-next-line max-lines-per-function -- Keep the original raster closure and call signature together.
  const buildApBoundaries = (entry: Ray, t: number, ai: number) => {
    const rays = entry.rays;
    const staticMode = !UI.stepDynamic;

    /* 无覆盖方向（-1）用相邻方向补值，保证闭环连续 */
    const raw = [];
    for (let i = 0; i < 5; i++) {
      const arr = new Float32Array(BAND_POINTS);
      let covered = false;
      for (let k = 0; k < BAND_POINTS; k++) {
        const v = rays[k * 5 + i];
        arr[k] = v;
        if (v >= 0) {
          covered = true;
        }
      }
      if (!covered) {
        raw.push(null);
        continue;
      }
      for (let k = 0; k < BAND_POINTS; k++) {
        if (arr[k] < 0) {
          arr[k] = arr[(k - 1 + BAND_POINTS) % BAND_POINTS]!;
        }
      }
      for (let k = BAND_POINTS - 1; k >= 0; k--) {
        if (arr[k] < 0) {
          arr[k] = arr[(k + 1) % BAND_POINTS]!;
        }
      }
      raw.push(arr);
    }

    /* ====== 静态模式：直接投影原始半径，零噪声零时间依赖 ====== */
    if (staticMode) {
      const bounds = [];
      for (let i = 0; i < 5; i++) {
        const src = raw[i]!;
        if (!src) {
          bounds.push(null);
          continue;
        }
        const spawn = { scale: 1, elastic: 0 };
        const pts = new Array<number[]>(BAND_POINTS);
        for (let k = 0; k < BAND_POINTS; k++) {
          const ang = (k / BAND_POINTS) * Math.PI * 2;
          const r = Math.max(2, src[k]! * spawn.scale);
          pts[k] = proj(entry.ap.x + Math.cos(ang) * r, entry.ap.y + Math.sin(ang) * r);
        }
        bounds.push(pts);
      }
      return bounds;
    }

    const cache = apNoiseCache[ai]!;
    const baseNoise = cache.baseNoise;
    const layerPhases = cache.layerPhases;
    const ampBase = waveParams.amplitude;
    const spdBase = waveParams.speed;

    const bounds = [];
    for (let i = 0; i < 5; i++) {
      const src = raw[i]!;
      if (!src) {
        bounds.push(null);
        continue;
      }
      const inner = i < 4 ? raw[i + 1]! : null;

      // 内快外慢：ratio 从 bandIdx=4(内)→1，bandIdx=0(外)→OUTER_SPEED_RATIO

      // 平方衰减让内层的"呼吸感"更明显，外层几乎只有缓慢漂移

      const ratio = getSpeedRatio(i);
      const layerAmp = ampBase * ratio;
      const layerFreqs = INNER_FREQS.map((f) => Math.max(1, Math.round(f * ratio)));
      const layerSpeed = spdBase * ratio;
      const lp = layerPhases[i]!;

      const pts = new Array<number[]>(BAND_POINTS);
      const spawn = { scale: 1, elastic: 0 };
      for (let k = 0; k < BAND_POINTS; k++) {
        const ang = (k / BAND_POINTS) * Math.PI * 2;
        const rOut = src[k]!;
        const rIn = inner ? Math.min(inner[k], rOut) : 0;
        const gap = Math.max(3, rOut - rIn);
        // Damp short-wave ripples close to the router and near pinched bands.

        const outerGap = i > 0 && raw[i - 1]! ? raw[i - 1]![k]! - rOut : gap;
        const A = Math.min(layerAmp, Math.max(0, Math.min(gap, outerGap)) * 0.28) * smoothstep(40, 200, rOut);

        // baseNoise 给稳定形状；twist 是该层独立的时间涟漪

        // —— 每层节奏/频率/相位都不同，不会看起来像整体在平移

        const shape = baseNoise[k]!;
        const twist =
          Math.sin(ang * layerFreqs[0] + lp.p1 + t * layerSpeed * 0.7) * 0.5 +
          Math.sin(ang * layerFreqs[1] + lp.p2 + t * layerSpeed * 1.0) * 0.3 +
          Math.cos(ang * layerFreqs[2] + lp.p3 + t * layerSpeed * 0.5) * 0.2;

        const noiseTotal = shape * 0.7 + twist;
        const r = Math.max(2, (rOut + A * noiseTotal) * spawn.scale);
        pts[k] = proj(entry.ap.x + Math.cos(ang) * r, entry.ap.y + Math.sin(ang) * r);
      }
      bounds.push(pts);
    }
    return bounds;
  };

  /* 辅助：闭合路径 + 二次贝塞尔平滑，用于 fill/stroke 前的 beginPath */
  const traceContour = (ctx: CanvasRenderingContext2D, pts: number[][]) => {
    if (!pts || pts.length < 3) {
      return false;
    }
    const n = pts.length;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      ctx.quadraticCurveTo(p1[0], p1[1], (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2);
    }
    ctx.closePath();
    return true;
  };

  // 分档模式完整帧 —— 离屏合成模式：

  // 对每个 band（外→内），source-over 合并所有 AP 的外轮廓 disc，

  // destination-out 挖掉更强的内一级 disc → 得到"所有 AP 合并后的单 band 环"，

  // 再统一 drawImage 回 heatCtx。同 band 多 AP 重叠只填一次，alpha 不叠加。

  // 最弱档铺满室内，不绘制额外的外缘

  const renderHeatStepFrame = (tForce: number) => {
    const ctx = heatCtx;
    ctx.clearRect(0, 0, W, H);

    const geo = computeBandGeo();
    const t = tForce;
    const bnds = geo.geo.map((e, ai) => buildApBoundaries(e, t, ai));

    /* 裁剪到户型内部（各房间多边形并集），热力不外溢 */
    ctx.save();
    clipHeatToRooms(ctx);

    const off = stepOffCtx;

    /* ---- 填充：外档(弱)→内档(强)，每档先合并所有 AP 的外轮廓 disc，再挖掉更强 disc ---- */
    for (let band = 0; band < 5; band++) {
      off.clearRect(0, 0, W, H);

      /* source-over：把所有 AP 的该 band 外轮廓 disc 合并填充成一个 blob */
      off.globalCompositeOperation = 'source-over';
      off.fillStyle = STEP_COLORS[band]!;
      // 室内无覆盖区域归入最低档。沿用房间裁剪和后续强档挖空，避免叠色。

      if (band === 0) {
        off.fillRect(0, 0, W, H);
      } else {
        for (const boundary of bnds) {
          const outer = boundary[band]!;
          if (outer) {
            traceContour(off, outer);
            off.fill();
            off.globalAlpha = 1;
          }
        }
      }

      /* destination-out：挖掉所有 AP 的下一档（更强）disc，只留下 [band, band+1) 之间的环 */
      if (band < 4) {
        off.globalCompositeOperation = 'destination-out';
        off.fillStyle = 'rgba(0,0,0,1)';
        for (const boundary of bnds) {
          const inner = boundary[band + 1]!;
          if (inner) {
            traceContour(off, inner);
            off.fill();
          }
        }
      }

      /* 画回主 canvas：带全局 BAND_ALPHA */
      off.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = BAND_ALPHA;
      ctx.drawImage(stepOff, 0, 0);
      ctx.globalAlpha = 1;
    }

    // The weakest band fills the entire indoor mask. Its old radius is not a color boundary.

    ctx.restore();
  };
  const drawGradient = () => {
    const ctx = heatCtx;
    ctx.clearRect(0, 0, W, H);

    /* 1) 热力图放大到平面（平滑 => 自然羽化） */
    heatPlanCtx.clearRect(0, 0, W, H);
    heatPlanCtx.imageSmoothingEnabled = true;
    heatPlanCtx.imageSmoothingQuality = 'high';
    heatPlanCtx.drawImage(lowHeat, 0, 0, GW, GH, 0, 0, W, H);

    /* 渐变热力也限制在户型地板并集内，包含边缘平滑像素在内一律不得越出墙外 */
    ctx.save();
    clipHeatToRooms(ctx);
    ctx.drawImage(heatPlan, 0, 0, W, H);
    ctx.restore();
  };

  // 阶段 2 的波前粒子：沿圆周分布，骑在向外推进的圆形波前上，

  // 颜色由所在位置的仿真信号强度决定（与热力层同一套取色规则）。

  const GEN_WAVE_PARTICLES: Record<'size' | 'ang' | 'ph' | 'spin' | 'lag' | 'wob', number>[] = [];
  const GEN_WAVE_COUNT = 168;
  for (let i = 0; i < GEN_WAVE_COUNT; i++) {
    const h1 = hash01(i * 3.7 + 1.3);
    const h2 = hash01(i * 9.1 + 4.7);
    const h3 = hash01(i * 5.3 + 8.9);
    GEN_WAVE_PARTICLES.push({
      ang: (i / GEN_WAVE_COUNT) * Math.PI * 2 + (h1 - 0.5) * 0.16,

      /* 落后波前的距离：少量略超前、多数贴着前沿，形成向外扩散的边缘 */
      lag: -12 + h2 * 42,
      size: 0.7 + h3 * 0.85,
      wob: 0.5 + h2 * 1.4,
      spin: (h3 - 0.5) * 0.18,
      ph: h1 * Math.PI * 2,
    });
  }

  /* 波前最大半径：覆盖所有房间角落（含墙厚余量），播完时快照正好全部揭示 */
  const waveMaxRadius = (cx: number, cy: number) => {
    let r = 0;
    for (const room of ROOMS) {
      for (const { x, y } of room.ring) {
        r = Math.max(r, Math.hypot(x - cx, y - cy));
      }
    }
    return r + 26;
  };

  // 某点的仿真色值：与 computeHeat 的取色规则完全一致（渐变/分档自适应），

  // 保证粒子颜色与它脚下已揭示的热力层同源、无色差

  const heatColorAt = (x: number, y: number) => {
    let bestS = apSignalAt(x, y);

    if (UI.colorMode === 'gradient') {
      if (bestS <= 0.015) {
        return [211, 47, 47];
      }
      return rampContinuous(bestS);
    }
    const rssi = sToRssi(bestS);
    const st = stepOf(rssi);
    const col = STEP_COLORS_RGB[st];
    const pos = Math.min(1, Math.max(0, (rssi - STEP_BAND_RSSI_BASE[st]) / 10));
    const bright = 0.9 + pos * 0.18;
    return [
      Math.min(255, Math.round(col[0] * bright)),
      Math.min(255, Math.round(col[1] * bright)),
      Math.min(255, Math.round(col[2] * bright)),
    ];
  };

  const drawWaveParticles = (
    ctx: CanvasRenderingContext2D,
    t: number,
    p2: number,
    cx: number,
    cy: number,
    radius: number,
  ) => { // eslint-disable-line max-params -- Preserve the original raster API and closure.
    if (p2 <= 0 || p2 >= 1) {
      return;
    }
    const fadeIn = smoothstep(0.015, 0.1, p2);
    const fadeOut = 1 - smoothstep(0.86, 1.0, p2);
    if (fadeIn <= 0 || fadeOut <= 0) {
      return;
    }

    /* 只让粒子出现在户型内部：波前推进到户型外时不在空白底图上留下浮尘 */
    ctx.save();
    clipHeatToRooms(ctx);

    const cap = genParticleCap();
    const ps = genParticleScale();
    for (let qi = 0; qi < GEN_WAVE_PARTICLES.length; qi++) {
      /* 小屏按固定节奏抽稀，数量降下来但分布仍然均匀 */
      if (cap < 0.8 && qi % 5 < 2) {
        continue;
      }
      const q = GEN_WAVE_PARTICLES[qi];
      const sz = q.size * ps;
      const th = q.ang + q.spin * t;
      const rr = Math.max(0, radius - q.lag - Math.sin(t * 2.1 + q.ph) * q.wob);
      const x = cx + Math.cos(th) * rr;
      const y = cy + Math.sin(th) * rr;
      const a = (0.55 + 0.32 * Math.sin(t * 4.2 + q.ph)) * fadeIn * fadeOut;
      if (a <= 0.02) {
        continue;
      }
      const col = heatColorAt(x, y);

      /* 同色柔光 + 实色粒子：颜色严格取仿真色值，靠一圈极浅高光在同色填充上保持可辨 */
      ctx.fillStyle = `rgba(${ col[0] },${ col[1] },${ col[2] },${ (a * 0.24).toFixed(3) })`;
      ctx.beginPath();
      ctx.arc(x, y, sz * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${ col[0] },${ col[1] },${ col[2] },${ a.toFixed(3) })`;
      ctx.beginPath();
      ctx.arc(x, y, sz, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${ (a * 0.38).toFixed(3) })`;
      ctx.lineWidth = Math.max(0.42, sz * 0.3);
      ctx.beginPath();
      ctx.arc(x, y, sz, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  /* 小屏粒子上限降了数量，单颗相应放大一点，避免缩到 390px 后细到看不见 */
  buildMask();
  computeHeat();
  const paint = (t: number) => {
    if (UI.colorMode === 'step') {
      renderHeatStepFrame(t);
    } else {
      drawGradient();
    }
  };
  paint(0);
  return {
    canvas,
    paint,
    particles: drawWaveParticles,
    radius: waveMaxRadius(router.x, router.y),
    coverage,
    rssiGrid,
    sGrid,
    stepGrid,
    interior,
  };
};
