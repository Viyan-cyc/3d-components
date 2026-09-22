import * as THREE from 'three';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { createScene, startLoop, addSimpleOrbit } from '../../shared/scene-setup';
import { animate } from '../../../src/animation';
import type { AnimationController } from '../../../src/animation';
import type { MapMouseEvent, GeoJSONFeature } from 'maplibre-gl';
// Vite 打包 MapLibre 的 worker 为独立 ESM chunk 并返回其 URL；用 setWorkerUrl 注入，
// 绕过 MapLibre 的 defaultWorkerUrl()——后者依赖 import.meta.url，在 Vite 下不匹配
// /^https?:/ 而返回空串，导致 worker 创建失败、矢量源永不加载。
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
declare module '*?worker&url' {
  const url: string;
  export default url;
}

// ===================== 常量 =====================
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const SOURCE_ID = 'openmaptiles';
const SOURCE_LAYER = 'building';
const EARTH_RADIUS_M = 6378137;
const TARGET_UNITS = 36; // bbox 长边归一化到约 36 个三维单位
const GROUND_MARGIN = 0.2; // 地面相对框选 bbox 外扩的比例：容纳边缘建筑延伸 + 地图背景
const DEFAULT_BUILDING_HEIGHT_M = 10;
const CAM_FAR = 1000;
const ORBIT_MAX_DISTANCE = 120;
const ANIM_DURATION = 0.6;
const MIN_DRAG_PX = 5;
const DEFAULT_CENTER: [number, number] = [116.4074, 39.9042]; // 北京
const DEFAULT_ZOOM = 15;

// ===================== 地理 / 几何辅助 =====================
interface BBox { west: number; south: number; east: number; north: number; }
interface ProjCtx { cx: number; cy: number; scale: number; }
type Ring = number[][]; // [ [lng, lat], ... ]
type PolygonRings = Ring[]; // [exterior, ...holes]

/** Web Mercator 投影到米（EPSG:3857，与 MapLibre 内部一致）。 */
function mercatorX(lng: number): number {
  return (EARTH_RADIUS_M * lng * Math.PI) / 180;
}
function mercatorY(lat: number): number {
  return EARTH_RADIUS_M * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
}

/** 取要素的所有多边形（Polygon 包一层，MultiPolygon 直接用）。 */
function featurePolygons(f: GeoJSONFeature): PolygonRings[] {
  const g = f.geometry as { type: string; coordinates: unknown };
  if (g.type === 'Polygon') return [g.coordinates as PolygonRings];
  if (g.type === 'MultiPolygon') return g.coordinates as PolygonRings[];
  return [];
}

/** 要素 footprint 的经纬度 bbox（所有顶点的 min/max）。 */
function featureBBox(f: GeoJSONFeature): { minLng: number; maxLng: number; minLat: number; maxLat: number } | null {
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
  let any = false;
  for (const poly of featurePolygons(f)) {
    for (const ring of poly) {
      for (const pt of ring) {
        any = true;
        if (pt[0] < minLng) minLng = pt[0];
        if (pt[0] > maxLng) maxLng = pt[0];
        if (pt[1] < minLat) minLat = pt[1];
        if (pt[1] > maxLat) maxLat = pt[1];
      }
    }
  }
  return any ? { minLng, maxLng, minLat, maxLat } : null;
}

/** 二维叉积 (ab×ac) 的 z 分量，>0 表示 c 在 ab 左侧。 */
function cross2(a: number[], b: number[], c: number[]): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** 线段 p1p2 与 p3p4 是否严格相交（忽略共线/端点相触）。 */
function segIntersect(p1: number[], p2: number[], p3: number[], p4: number[]): boolean {
  const d1 = cross2(p3, p4, p1), d2 = cross2(p3, p4, p2);
  const d3 = cross2(p1, p2, p3), d4 = cross2(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** 点是否在多边形外环内（射线法，用于检测 bbox 角点落入 footprint）。 */
function pointInRing(pt: number[], ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * 要素 footprint 与框选 bbox 是否真正相交（含跨框边界的建筑）：
 * 顶点落入 bbox / bbox 角点落入 footprint / footprint 边与 bbox 边相交。
 * 比单纯顶点判定更全，避免框选边缘的建筑被漏掉（“有些建筑没 3D 化”）。
 */
function featureIntersectsBBox(f: GeoJSONFeature, bbox: BBox): boolean {
  const polys = featurePolygons(f);
  if (polys.length === 0) return false;
  const corners: number[][] = [
    [bbox.west, bbox.south], [bbox.east, bbox.south], [bbox.east, bbox.north], [bbox.west, bbox.north],
  ];
  for (const poly of polys) {
    if (poly.length === 0) continue;
    for (const ring of poly) {
      // 1. 顶点落入 bbox
      for (const pt of ring) {
        if (pt[0] >= bbox.west && pt[0] <= bbox.east && pt[1] >= bbox.south && pt[1] <= bbox.north) return true;
      }
      // 2. footprint 边与 bbox 边相交（跨框建筑）
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        for (let k = 0; k < 4; k++) {
          if (segIntersect(ring[j], ring[i], corners[k], corners[(k + 1) % 4])) return true;
        }
      }
    }
    // 3. bbox 角点落入 footprint（大建筑包住框角）
    for (const c of corners) if (pointInRing(c, poly[0])) return true;
  }
  return false;
}

/** shape 坐标 (sx, sy)=(x3,-z3) 下的有符号面积，>0 为 CCW。 */
function signedAreaShape(pts: number[][]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    s += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1];
  }
  return s;
}

interface GeocodeResult {
  lon: number; lat: number; label: string;
  bbox: [number, number, number, number] | null; // [west, south, east, north]
}

/** Nominatim（OSM 官方）免费地理编码：地名 → 经纬度，免 token。 */
async function geocode(query: string): Promise<GeocodeResult | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=zh&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;
  const arr = (await res.json()) as Array<{
    lat: string; lon: string; display_name: string; boundingbox?: string[];
  }>;
  if (!arr.length) return null;
  const r = arr[0];
  const bb = r.boundingbox?.map(Number); // Nominatim: [south, north, west, east]
  const bbox: GeocodeResult['bbox'] = bb && bb.length === 4
    ? [bb[2], bb[0], bb[3], bb[1]]
    : null;
  return { lon: parseFloat(r.lon), lat: parseFloat(r.lat), label: r.display_name, bbox };
}

/** Nominatim 搜索建议：返回多条模糊匹配结果供下拉选择（autocomplete）。 */
async function suggest(query: string): Promise<GeocodeResult[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=zh&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return [];
  const arr = (await res.json()) as Array<{
    lat: string; lon: string; display_name: string; boundingbox?: string[];
  }>;
  return arr.map((it) => {
    const bb = it.boundingbox?.map(Number); // Nominatim: [south, north, west, east]
    const bbox: GeocodeResult['bbox'] = bb && bb.length === 4
      ? [bb[2], bb[0], bb[3], bb[1]]
      : null;
    return { lon: parseFloat(it.lon), lat: parseFloat(it.lat), label: it.display_name, bbox };
  });
}

// ===================== initDemo =====================
export function initDemo(canvas: HTMLCanvasElement, ctrl: HTMLElement): () => void {
  const card = canvas.closest('.demo-card')!;
  const mapContainer = card.querySelector<HTMLElement>('#map3d-map')!;
  const boxEl = card.querySelector<HTMLElement>('#map3d-boxsel')!;
  const hintEl = card.querySelector<HTMLElement>('#map3d-hint')!;
  const geoInput = card.querySelector<HTMLInputElement>('#m3d-geocode')!;
  const goBtn = card.querySelector<HTMLButtonElement>('#m3d-go')!;
  const suggestEl = card.querySelector<HTMLElement>('#m3d-suggest')!;

  // ─── Three.js 场景 ──────────────────────────────────────
  const { renderer, scene, camera, resize } = createScene(canvas);
  camera.far = CAM_FAR;
  camera.updateProjectionMatrix();
  camera.position.set(TARGET_UNITS * 0.7, TARGET_UNITS * 0.55, TARGET_UNITS * 0.9);
  camera.lookAt(0, 0, 0);

  const orbit = addSimpleOrbit(canvas, camera, () => new THREE.Vector3(0, 0, 0));
  orbit.maxDistance = ORBIT_MAX_DISTANCE;
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.05;
  orbit.update();

  const buildingMaterial = new THREE.MeshStandardMaterial({
    color: 0xc9d2dc, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide,
  });
  const buildingGroup = new THREE.Group();
  scene.add(buildingGroup);
  const buildings: THREE.Mesh[] = [];
  const animControllers: AnimationController[] = [];
  let ground: THREE.Mesh | null = null;

  // 缓存上一次查询结果，供高度倍率滑块即时重建
  let lastFeats: GeoJSONFeature[] = [];
  let lastProj: ProjCtx | null = null;
  let lastBBox: BBox | null = null;
  let pendingExt: BBox | null = null; // 地图快照裁切用的外扩区域（地面 > 框选 bbox）
  let pendingFeats: GeoJSONFeature[] = []; // fitBounds 前查询的建筑要素（避免外扩降级后瓦片不足）
  let heightMult = 1.5;

  // ─── 控制面板 ──────────────────────────────────────────
  ctrl.innerHTML = `
    <h3>Map3D</h3>
    <button id="m3d-gen" disabled>生成 3D</button>
    <button id="m3d-clear">清除建筑</button>
    <label><span>高度倍率: <code id="m3d-hv">${heightMult.toFixed(1)}</code></span>
      <input type="range" id="m3d-h" min="0.2" max="4" step="0.1" value="${heightMult.toFixed(1)}" /></label>
    <p class="info">Shift+拖拽框选 → 生成 3D</p>`;
  const btnGen = ctrl.querySelector<HTMLButtonElement>('#m3d-gen')!;
  const btnClear = ctrl.querySelector<HTMLButtonElement>('#m3d-clear')!;
  const hRange = ctrl.querySelector<HTMLInputElement>('#m3d-h')!;
  const hLabel = ctrl.querySelector<HTMLElement>('#m3d-hv')!;
  btnClear.addEventListener('click', clearBuildings);
  hRange.addEventListener('input', () => {
    heightMult = parseFloat(hRange.value);
    hLabel.textContent = heightMult.toFixed(1);
    if (lastFeats.length && lastProj) {
      clearBuildings();
      extrudeBuildings(lastFeats, lastProj);
    }
  });

  // ─── MapLibre 地图 ─────────────────────────────────────
  maplibregl.setWorkerUrl(workerUrl); // 显式指定 worker，绕过 Vite 下失效的 defaultWorkerUrl()
  const map = new maplibregl.Map({
    container: mapContainer,
    style: STYLE_URL,
    center: DEFAULT_CENTER,
    zoom: DEFAULT_ZOOM,
    pitch: 0,
    bearing: 0,
    preserveDrawingBuffer: true, // 地图快照必需
  });
  map.boxZoom.disable(); // 把 Shift+拖拽让给框选

  // ─── 框选 ──────────────────────────────────────────────
  let bbox: BBox | null = null;
  let selecting = false;
  let startPx: { x: number; y: number } | null = null;
  let currentPx: { x: number; y: number } | null = null;

  function updateBox(): void {
    if (!startPx || !currentPx) return;
    boxEl.style.left = `${Math.min(startPx.x, currentPx.x)}px`;
    boxEl.style.top = `${Math.min(startPx.y, currentPx.y)}px`;
    boxEl.style.width = `${Math.abs(currentPx.x - startPx.x)}px`;
    boxEl.style.height = `${Math.abs(currentPx.y - startPx.y)}px`;
  }

  function onMapMouseDown(e: MapMouseEvent): void {
    if (!e.originalEvent.shiftKey) return;
    selecting = true;
    startPx = { x: e.point.x, y: e.point.y };
    currentPx = startPx;
    map.dragPan.disable();
    boxEl.style.display = 'block';
    updateBox();
  }

  function onMapMouseMove(e: MapMouseEvent): void {
    if (!selecting) return;
    currentPx = { x: e.point.x, y: e.point.y };
    updateBox();
  }

  function finalizeSelection(): void {
    if (!selecting) return;
    selecting = false;
    map.dragPan.enable();
    if (!startPx || !currentPx
      || Math.abs(currentPx.x - startPx.x) < MIN_DRAG_PX
      || Math.abs(currentPx.y - startPx.y) < MIN_DRAG_PX) {
      boxEl.style.display = 'none';
      return;
    }
    const minPx = { x: Math.min(startPx.x, currentPx.x), y: Math.min(startPx.y, currentPx.y) };
    const maxPx = { x: Math.max(startPx.x, currentPx.x), y: Math.max(startPx.y, currentPx.y) };
    const nw = map.unproject(minPx); // 左上 → 西北
    const se = map.unproject(maxPx); // 右下 → 东南
    bbox = { west: nw.lng, south: se.lat, east: se.lng, north: nw.lat };
    btnGen.disabled = false;
  }

  const onDocMouseUp = (): void => finalizeSelection();
  map.on('mousedown', onMapMouseDown);
  map.on('mousemove', onMapMouseMove);
  document.addEventListener('mouseup', onDocMouseUp, true);

  // ─── 地名定位（Nominatim 免费地理编码）─────────────────
  function flyToResult(r: GeocodeResult): void {
    if (r.bbox) {
      const [w, s, e, n] = r.bbox;
      map.fitBounds([[w, s], [e, n]], { padding: 20, maxZoom: 16 });
    } else {
      map.flyTo({ center: [r.lon, r.lat], zoom: 14 });
    }
  }

  async function doLocate(): Promise<void> {
    const q = geoInput.value.trim();
    if (!q) return;
    hideSuggest();
    goBtn.disabled = true;
    hintEl.textContent = `定位「${q}」中…`;
    try {
      const r = await geocode(q);
      if (!r) { hintEl.textContent = `未找到「${q}」，请换关键词`; return; }
      flyToResult(r);
      hintEl.textContent = `已定位：${r.label.split(',')[0]} · Shift+拖拽框选`;
    } catch {
      hintEl.textContent = '定位失败，请检查网络后重试';
    } finally {
      goBtn.disabled = false;
    }
  }

  // ─── 搜索建议（输入时模糊匹配下拉）─────────────────────
  // Nominatim 限速 1 req/s，用 500ms 防抖 + 至少 2 字符触发
  let suggestTimer: ReturnType<typeof setTimeout> | null = null;
  let suggestReqId = 0;
  let suggestItems: GeocodeResult[] = [];
  let activeIdx = -1;

  function hideSuggest(): void {
    suggestEl.style.display = 'none';
    suggestEl.innerHTML = '';
    suggestItems = [];
    activeIdx = -1;
  }

  function renderSuggest(items: GeocodeResult[]): void {
    suggestItems = items;
    activeIdx = -1;
    suggestEl.innerHTML = '';
    if (!items.length) { suggestEl.style.display = 'none'; return; }
    for (const r of items) {
      const li = document.createElement('li');
      li.textContent = r.label;
      // mousedown（而非 click）+ preventDefault，避免失焦导致下拉先消失
      li.addEventListener('mousedown', (e) => { e.preventDefault(); pickSuggest(r); });
      suggestEl.appendChild(li);
    }
    suggestEl.style.display = 'block';
  }

  function updateActive(): void {
    const lis = suggestEl.querySelectorAll('li');
    lis.forEach((li, i) => li.classList.toggle('active', i === activeIdx));
    const el = lis[activeIdx] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }

  function pickSuggest(r: GeocodeResult): void {
    geoInput.value = r.label.split(',')[0];
    hideSuggest();
    flyToResult(r);
    hintEl.textContent = `已定位：${r.label.split(',')[0]} · Shift+拖拽框选`;
  }

  async function runSuggest(q: string): Promise<void> {
    const myId = ++suggestReqId;
    const results = await suggest(q);
    if (myId !== suggestReqId) return; // 已被新请求覆盖，丢弃旧结果
    renderSuggest(results);
  }

  function onGeoInput(): void {
    const q = geoInput.value.trim();
    if (suggestTimer) clearTimeout(suggestTimer);
    if (q.length < 2) { hideSuggest(); return; }
    suggestTimer = setTimeout(() => void runSuggest(q), 500);
  }

  function onGeoKeydown(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown' && suggestItems.length) {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % suggestItems.length;
      updateActive();
    } else if (e.key === 'ArrowUp' && suggestItems.length) {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + suggestItems.length) % suggestItems.length;
      updateActive();
    } else if (e.key === 'Enter') {
      if (activeIdx >= 0 && suggestItems[activeIdx]) {
        e.preventDefault();
        pickSuggest(suggestItems[activeIdx]);
      } else {
        void doLocate();
      }
    } else if (e.key === 'Escape') {
      hideSuggest();
    }
  }

  geoInput.addEventListener('input', onGeoInput);
  geoInput.addEventListener('keydown', onGeoKeydown);
  geoInput.addEventListener('blur', () => hideSuggest());
  goBtn.addEventListener('click', () => void doLocate());

  // ─── 生成 3D ───────────────────────────────────────────
  btnGen.addEventListener('click', () => {
    if (!bbox) return;
    btnGen.disabled = true;
    hintEl.textContent = '加载瓦片并生成 3D…';
    // 先在当前视图查询建筑要素（此时建筑瓦片已加载）；不在 fitBounds 后查，
    // 避免外扩区域降低 zoom 导致建筑瓦片不足、查不到建筑
    const feats = map.querySourceFeatures(SOURCE_ID, { sourceLayer: SOURCE_LAYER });
    pendingFeats = feats.filter((f) => featureIntersectsBBox(f, bbox!));
    // 地面区域 = 所有建筑 footprint bbox ∪ 框选 bbox，再外扩 margin；
    // 动态罩住全部纳入建筑（含跨框边缘的），建筑不会跑到地面外
    let minLng = bbox.west, maxLng = bbox.east, minLat = bbox.south, maxLat = bbox.north;
    for (const f of pendingFeats) {
      const fb = featureBBox(f);
      if (!fb) continue;
      if (fb.minLng < minLng) minLng = fb.minLng;
      if (fb.maxLng > maxLng) maxLng = fb.maxLng;
      if (fb.minLat < minLat) minLat = fb.minLat;
      if (fb.maxLat > maxLat) maxLat = fb.maxLat;
    }
    const gw = maxLng - minLng, gh = maxLat - minLat;
    pendingExt = {
      west: minLng - gw * GROUND_MARGIN, east: maxLng + gw * GROUND_MARGIN,
      south: minLat - gh * GROUND_MARGIN, north: maxLat + gh * GROUND_MARGIN,
    };
    map.fitBounds([[pendingExt.west, pendingExt.south], [pendingExt.east, pendingExt.north]], { padding: 20 });
    if (!map.isMoving() && map.areTilesLoaded()) {
      onReady();
    } else {
      map.once('idle', onReady);
    }
  });

  function onReady(): void {
    // 投影基于地面区域 ext（= 建筑足迹 ∪ 框选 bbox + 外扩 margin），而非框选 bbox：
    // 地面与建筑共享同一中心/缩放，且地面长边归一化到 TARGET_UNITS，所有建筑足迹
    // 落在 ext 内 → 建筑必在地面范围内，并与地图快照贴图对齐。
    const ext = pendingExt ?? bbox;
    if (!ext) return;
    const minMx = mercatorX(ext.west), maxMx = mercatorX(ext.east);
    const minMy = mercatorY(ext.south), maxMy = mercatorY(ext.north);
    const cx = (minMx + maxMx) / 2, cy = (minMy + maxMy) / 2;
    const extW = maxMx - minMx, extH = maxMy - minMy;
    const scale = TARGET_UNITS / Math.max(extW, extH);
    const proj: ProjCtx = { cx, cy, scale };

    // 建筑要素已在 fitBounds 前查询（pendingFeats），这里直接用
    const inBox = pendingFeats;

    lastFeats = inBox;
    lastProj = proj;
    lastBBox = bbox;

    clearBuildings();
    disposeGround();
    if (inBox.length === 0) {
      hintEl.textContent = '该区域无建筑数据，请重选';
      btnGen.disabled = false;
      return;
    }
    scene.add(buildGround(ext, proj));
    extrudeBuildings(inBox, proj);
    hintEl.textContent = `已生成 ${inBox.length} 栋建筑 · Shift+拖拽重选`;
    btnGen.disabled = false;
  }

  /** 地图快照裁切为地面贴图，尺寸 = 传入区域（外扩后的 ext）的 Mercator 尺寸（按同一 scale）。 */
  function buildGround(b: BBox, p: ProjCtx): THREE.Mesh {
    const canvas = map.getCanvas();
    // map.project() 返回 CSS 像素，而 canvas 绘制缓冲是设备像素（CSS × pixelRatio）；
    // 采样源区域必须换算到设备像素，否则高 DPR 屏会裁错区域 → 贴图错位、与建筑对不上
    const dpr = canvas.width / Math.max(1, map.getContainer().clientWidth);
    const nw = map.project([b.west, b.north]); // 左上像素（CSS）
    const se = map.project([b.east, b.south]); // 右下像素（CSS）
    const pxX = Math.min(nw.x, se.x), pxY = Math.min(nw.y, se.y);
    const pxW = Math.max(1, Math.round(Math.abs(se.x - nw.x)));
    const pxH = Math.max(1, Math.round(Math.abs(se.y - nw.y)));
    const sx = pxX * dpr, sy = pxY * dpr, sw = pxW * dpr, sh = pxH * dpr;
    const crop = document.createElement('canvas');
    crop.width = Math.max(1, Math.round(sw));
    crop.height = Math.max(1, Math.round(sh));
    const ctx = crop.getContext('2d')!;
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, crop.width, crop.height);
    const tex = new THREE.CanvasTexture(crop);
    tex.colorSpace = THREE.SRGBColorSpace;
    // 用默认 flipY=true：图像北落到 world -Z，与 buildShape 把建筑北翻到 world -Z 一致；
    // 二者同向，建筑落在地图 footprint 上，且 NE 相机下北朝上、东朝右（匹配 2D 地图）。
    tex.needsUpdate = true;

    const bboxW = mercatorX(b.east) - mercatorX(b.west);
    const bboxH = mercatorY(b.north) - mercatorY(b.south);
    const geo = new THREE.PlaneGeometry(bboxW * p.scale, bboxH * p.scale);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 });
    const g = new THREE.Mesh(geo, mat);
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    ground = g;
    return g;
  }

  /** 把单个要素拉伸成 ExtrudeGeometry（Polygon/MultiPolygon 均支持）。 */
  function buildBuilding(feature: GeoJSONFeature, p: ProjCtx): THREE.Mesh | null {
    debugger
    const polygons = featurePolygons(feature);
    if (polygons.length === 0) return null;
    const shapes: THREE.Shape[] = [];
    for (const polygon of polygons) {
      if (polygon.length === 0) continue;
      shapes.push(buildShape(polygon, p));
    }
    if (shapes.length === 0) return null;

    const props = feature.properties ?? {};
    const h = Number(props.render_height ?? props.height ?? DEFAULT_BUILDING_HEIGHT_M);
    const minh = Number(props.render_min_height ?? props.min_height ?? 0);
    const scaledHeight = p.scale * h * heightMult;
    const scaledMinHeight = p.scale * minh * heightMult;
    if (!(scaledHeight > 0)) return null;

    const geo = new THREE.ExtrudeGeometry(shapes, { depth: scaledHeight, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2); // 挤出方向 +Z → +Y，footprint 回到 (x3, z3)
    geo.translate(0, scaledMinHeight, 0);
    const mesh = new THREE.Mesh(geo, buildingMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /** 由多边形（外环 + 孔）构建 Shape，坐标 (x3, -z3)，外环 CCW / 孔 CW。 */
  function buildShape(polygon: PolygonRings, p: ProjCtx): THREE.Shape {
    // shape 坐标 (x3, z3)：经 rotateX(-π/2) 后 footprint 落到 world (x3, -z3)。
    // 这里用 +z3（而非 -z3）是有意把北翻到 world -Z，配合地面 flipY=true(默认)，
    // 使 NE 相机下“北朝上、东朝右”，与 2D 北朝上地图一致（修正 XZ 平面手性导致的镜像）。
    const toShapeCoords = (ring: Ring): number[][] =>
      ring.map(([lng, lat]) => {
        const x3 = (mercatorX(lng) - p.cx) * p.scale;
        const z3 = (mercatorY(lat) - p.cy) * p.scale;
        return [x3, z3];
      });

    const exterior = toShapeCoords(polygon[0]);
    if (signedAreaShape(exterior) < 0) exterior.reverse(); // CCW → 法线朝外
    const shape = new THREE.Shape();
    shape.moveTo(exterior[0][0], exterior[0][1]);
    for (let i = 1; i < exterior.length; i++) shape.lineTo(exterior[i][0], exterior[i][1]);
    shape.closePath();

    for (let h = 1; h < polygon.length; h++) {
      const hole = toShapeCoords(polygon[h]);
      if (signedAreaShape(hole) > 0) hole.reverse(); // CW，与外环相反
      const path = new THREE.Path();
      path.moveTo(hole[0][0], hole[0][1]);
      for (let i = 1; i < hole.length; i++) path.lineTo(hole[i][0], hole[i][1]);
      path.closePath();
      shape.holes.push(path);
    }
    return shape;
  }

  function extrudeBuildings(feats: GeoJSONFeature[], p: ProjCtx): void {
    const stagger = Math.min(0.03, 2 / Math.max(1, feats.length));
    feats.forEach((f, i) => {
      const mesh = buildBuilding(f, p);
      if (!mesh) return;
      mesh.scale.set(1, 0, 1);
      buildingGroup.add(mesh);
      buildings.push(mesh);
      const c = animate(mesh, {
        to: { scale: { x: 1, y: 1, z: 1 } },
        duration: ANIM_DURATION,
        delay: i * stagger,
        ease: 'easeOut',
      }).play();
      animControllers.push(c);
    });
  }

  function clearBuildings(): void {
    animControllers.forEach((c) => { try { c.destroy(); } catch { /* 已销毁 */ } });
    animControllers.length = 0;
    for (const b of buildings) { b.geometry.dispose(); buildingGroup.remove(b); }
    buildings.length = 0;
  }

  function disposeGround(): void {
    if (!ground) return;
    ground.geometry.dispose();
    const m = ground.material as THREE.MeshStandardMaterial;
    m.map?.dispose();
    m.dispose();
    scene.remove(ground);
    ground = null;
  }

  // ─── 渲染循环 ──────────────────────────────────────────
  const stop = startLoop(renderer, scene, camera, resize, () => {
    orbit.update();
  });

  // ─── 清理 ──────────────────────────────────────────────
  return () => {
    stop();
    if (suggestTimer) clearTimeout(suggestTimer);
    orbit.dispose();
    clearBuildings();
    buildingMaterial.dispose();
    disposeGround();
    map.remove();
    document.removeEventListener('mouseup', onDocMouseUp, true);
  };
}
