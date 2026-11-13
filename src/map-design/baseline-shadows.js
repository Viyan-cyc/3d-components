import {MapExperience} from '../map/map-experience.js';
// Design-reference port, not production component code. Source SHA256 b7058768ae9dcac008b942059caf885a23657c759a1f93181777f8e0e3a050b7
import maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export const shadowsMethods={
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1873
scheduleBuildingShadows() {
    clearTimeout(this._shadowGeometryTimer);
    // 光照滑块拖动时合并连续刷新，避免每个输入帧都重算数百栋建筑。
    this._shadowGeometryTimer = this.later(() => this.refreshBuildingShadows(), 64);
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1880
scheduleTransitionShadows() {
    if (this._transitionShadowTimer) return;
    const now = (window.performance && performance.now) ? performance.now() : Date.now();
    const elapsed = now - (this._lastTransitionShadowAt || 0);
    const delay = Math.max(0, 120 - elapsed);
    this._transitionShadowTimer = this.later(() => {
      this._transitionShadowTimer = null;
      this._lastTransitionShadowAt = (window.performance && performance.now) ? performance.now() : Date.now();
      this.refreshBuildingShadows();
    }, delay);
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1893
shadowSourceBuildings() {
    const rounded = this._roundedBuildingFeatures || [];
    const now = Date.now();
    if (this._shadowFallbackFeatures && now - (this._shadowFallbackAt || 0) < 220) return this._shadowFallbackFeatures;
    const m = this.map;
    const src = m && this.vecSource();
    if (!m || !src) return rounded;
    let raw = [];
    try { raw = m.querySourceFeatures(src, { sourceLayer: 'building' }) || []; } catch (e) { return rounded; }
    // querySourceFeatures 会同时返回视野外的预加载瓦片和瓦片重复项。
    // 先筛到当前视野及投影缓冲区，再按离镜头中心的距离排序，避免固定上限被屏幕外建筑抢占。
    const bounds = m.getBounds();
    const spanX = Math.max(0.0001, bounds.getEast() - bounds.getWest());
    const spanY = Math.max(0.0001, bounds.getNorth() - bounds.getSouth());
    const padded = {
      west: bounds.getWest() - spanX * 0.32,
      east: bounds.getEast() + spanX * 0.32,
      south: bounds.getSouth() - spanY * 0.32,
      north: bounds.getNorth() + spanY * 0.32,
    };
    // OpenFreeMap 在哈利克近景瓦片中只有极少建筑轮廓；只把当前视野附近的补充 OSM 白模
    // 加入投影计算，避免手机端在拖动视角时遍历整个城市背景数据集。
    if (this.isHalicRegionView(m.getCenter())) {
      const extra = this.assets.halic;
      if (extra && Array.isArray(extra.features)) {
        const nearby = extra.features.filter(feature => {
          const box = feature.bbox;
          return !box || !(box[2] < padded.west || box[0] > padded.east || box[3] < padded.south || box[1] > padded.north);
        });
        raw = raw.concat(nearby);
      }
    }
    const center = m.getCenter();
    const metersPerLon = 111320 * Math.cos(center.lat * Math.PI / 180);
    const candidates = [], seen = new Set();
    for (const feature of raw) {
      const gj = feature.toJSON ? feature.toJSON() : { type: 'Feature', properties: feature.properties || {}, geometry: feature.geometry };
      if (!gj.geometry || !/Polygon/.test(gj.geometry.type) || this.isOrientalPearlFeature(feature, gj)) continue;
      const p = gj.properties || {};
      // 哈利克会议中心与普通建筑统一按矢量数据中的真实体块高度生成投影。
      const height = Math.max(3, +(p.render_height ?? p.height ?? 6) || 6);
      let box;
      try { box = turf.bbox(gj); } catch (e) { continue; }
      if (box[2] < padded.west || box[0] > padded.east || box[3] < padded.south || box[1] > padded.north) continue;
      const boxKey = box.map(v => v.toFixed(6)).join(',');
      const key = `${feature.id ?? p.osm_id ?? p.id ?? ''}:${boxKey}:${height}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const featureCenterX = (box[0] + box[2]) * 0.5;
      const featureCenterY = (box[1] + box[3]) * 0.5;
      const dx = (featureCenterX - center.lng) * metersPerLon;
      const dy = (featureCenterY - center.lat) * 111320;
      candidates.push({ feature: { ...gj, properties: { ...p, height } }, distanceSq: dx * dx + dy * dy });
    }
    candidates.sort((a, b) => a.distanceSq - b.distanceSq);
    const features = candidates.slice(0, 1800).map(item => item.feature);
    this._shadowFallbackFeatures = features;
    this._shadowFallbackAt = now;
    this._shadowFallbackVersion = (this._shadowFallbackVersion || 0) + 1;
    return features.length ? features : rounded;
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1955
refreshBuildingShadows(...args) { return MapExperience.prototype.refreshBuildingShadows.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2041
scheduleShadowRaster() {
    clearTimeout(this._shadowRasterTimer);
    this._shadowRasterTimer = this.later(() => this.renderShadowRaster(this._shadowFeatures || []), 42);
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2046
shadowRasterOpacity(...args) { return MapExperience.prototype.shadowRasterOpacity.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2061
renderShadowRaster(features) {
    const m = this.map;
    const canvas = this._shadowCanvas;
    if (!m || !canvas) return;
    const source = m.getSource('sh-shadow-raster');
    if (!source) return;
    // 在修改画布前先恢复 CanvasSource 更新，避免慢设备上被上一次延迟暂停抢先截断。
    clearTimeout(this._shadowCanvasPauseTimer);
    try { if (source.play) source.play(); } catch (e) {}

    // 在当前视野外保留缓冲区，防止高斯模糊和长投影在画布边缘被裁切。
    const bounds = m.getBounds();
    let west = bounds.getWest(), east = bounds.getEast();
    let south = bounds.getSouth(), north = bounds.getNorth();
    const padX = Math.max(0.0008, (east - west) * 0.22);
    const padY = Math.max(0.0008, (north - south) * 0.22);
    west -= padX; east += padX; south -= padY; north += padY;
    const coordinates = [[west, north], [east, north], [east, south], [west, south]];
    const coordinateKey = [west, north, east, south].map(v => v.toFixed(7)).join(':');

    const mapCanvas = m.getCanvas();
    const cssSize = Math.max(mapCanvas.clientWidth || 700, mapCanvas.clientHeight || 700);
    const size = Math.max(768, Math.min(1280, Math.round(cssSize * 1.45)));
    if (canvas.width !== size || canvas.height !== size) {
      canvas.width = size;
      canvas.height = size;
    }
    if (!this._shadowMaskCanvas) this._shadowMaskCanvas = document.createElement('canvas');
    const mask = this._shadowMaskCanvas;
    if (mask.width !== size || mask.height !== size) { mask.width = size; mask.height = size; }
    const maskCtx = mask.getContext('2d');
    const outCtx = canvas.getContext('2d');
    maskCtx.clearRect(0, 0, size, size);
    maskCtx.fillStyle = '#ffffff';
    maskCtx.globalAlpha = 1;

    const toPixel = (coord) => [
      (coord[0] - west) / (east - west) * size,
      (north - coord[1]) / (north - south) * size,
    ];
    const drawPolygon = (polygon) => {
      maskCtx.beginPath();
      for (const ring of polygon) {
        if (!ring || ring.length < 4) continue;
        const first = toPixel(ring[0]);
        maskCtx.moveTo(first[0], first[1]);
        for (let i = 1; i < ring.length; i++) {
          const point = toPixel(ring[i]);
          maskCtx.lineTo(point[0], point[1]);
        }
        maskCtx.closePath();
      }
      try { maskCtx.fill('evenodd'); } catch (e) { maskCtx.fill(); }
    };
    // 所有投影先以不透明白色写入同一遮罩；重叠区域仍然只有一份颜色，不会越叠越深。
    for (const feature of (features || [])) {
      const geometry = feature && feature.geometry;
      if (!geometry) continue;
      if (geometry.type === 'Polygon') drawPolygon(geometry.coordinates);
      else if (geometry.type === 'MultiPolygon') for (const polygon of geometry.coordinates) drawPolygon(polygon);
    }

    const softNorm = Math.max(0, Math.min(1, this.state.shadowSoftness / 2));
    if (!this._shadowBlurCanvas) this._shadowBlurCanvas = document.createElement('canvas');
    const blurCanvas = this._shadowBlurCanvas;
    if (blurCanvas.width !== size || blurCanvas.height !== size) { blurCanvas.width = size; blurCanvas.height = size; }
    const blurCtx = blurCanvas.getContext('2d');
    blurCtx.clearRect(0, 0, size, size);
    if (softNorm <= 0.001) {
      // 0%：直接使用实体联合遮罩，不做任何高斯模糊或周向扩散。
      blurCtx.drawImage(mask, 0, 0);
    } else {
      // 虚化沿光照反方向做单向采样，并只保留少量横向柔边。
      // 因此投影会向一个方向拖开，而不会在建筑四周形成均匀光晕。
      const shadowBearing = ((this.state.azimuth + 180) % 360) * Math.PI / 180;
      const directionX = Math.sin(shadowBearing);
      const directionY = -Math.cos(shadowBearing);
      const directionalSpread = 4 + Math.pow(softNorm, 0.82) * 42;
      const edgeBlur = 0.5 + Math.pow(softNorm, 0.9) * 8;
      const samples = 3 + Math.round(softNorm * 7);
      blurCtx.save();
      blurCtx.filter = `blur(${edgeBlur}px)`;
      for (let i = 0; i < samples; i++) {
        const progress = samples <= 1 ? 0 : i / (samples - 1);
        blurCtx.globalAlpha = (1.35 / samples) * (1 - progress * 0.55);
        blurCtx.drawImage(mask, directionX * directionalSpread * progress, directionY * directionalSpread * progress);
      }
      blurCtx.restore();
    }

    // 仍然只合成同一张联合遮罩，建筑之间不会因相互重叠而叠加变黑。
    outCtx.clearRect(0, 0, size, size);
    const densityPasses = softNorm <= 0.001 ? 1 : 1 + Math.round(softNorm * 2);
    for (let i = 0; i < densityPasses; i++) outCtx.drawImage(blurCanvas, 0, 0);
    outCtx.save();
    outCtx.globalCompositeOperation = 'source-in';
    // 长度已经随建筑生长，不再让透明度重复从零生长；Z15 起即可看到接地阴影。
    // 高虚化的补偿与当前浓度统一由 shadowRasterOpacity() 计算。
    const alpha = this.shadowRasterOpacity();
    // 画布内只保留一份不透明灰色遮罩，透明度由单个 raster 图层统一控制；
    // 因此建筑相互重叠时不会继续累积变黑。
    outCtx.fillStyle = this.state.shadowColor;
    outCtx.fillRect(0, 0, size, size);
    outCtx.restore();

    // 参数调节不会改变地图范围；避免每个 input 事件都重设 CanvasSource 四角，
    // 否则部分设备会短暂清空纹理。只有地图真的移动后才更新地理范围。
    if (coordinateKey !== this._shadowCoordinateKey) {
      try { source.setCoordinates(coordinates); this._shadowCoordinateKey = coordinateKey; } catch (e) {}
    }
    try { m.setPaintProperty('sh-shadow-raster', 'raster-opacity', alpha); } catch (e) {}
    m.triggerRepaint();
    // 给 GPU 和地图重绘留出稳定上传窗口；连续拖动会持续重置该计时器。
    this._shadowCanvasPauseTimer = this.later(() => {
      try {
        m.triggerRepaint();
        if (source.pause) source.pause();
      } catch (e) {}
    }, 520);
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2182
applyShadow() {
    const m = this.map;
    // 地标材质或模型尚未就绪时不能阻断普通建筑投影的更新。
    try { this.applyPearlStyle(); } catch (e) {}
    if (!m || !m.getLayer('sh-shadow-raster')) return;
    // 旧的半透明面和描边全部停用，避免颜色叠加以及只模糊轮廓的假柔化。
    for (const id of ['sh-shadow', 'sh-shadow-edge']) {
      if (!m.getLayer(id)) continue;
      try { m.setLayoutProperty(id, 'visibility', 'none'); } catch (e) {}
      try { m.setPaintProperty(id, id === 'sh-shadow' ? 'fill-opacity' : 'line-opacity', 0); } catch (e) {}
    }
    for (let i = 1; i <= 8; i++) {
      const id = `sh-shadow-soft-${i}`;
      if (!m.getLayer(id)) continue;
      try { m.setPaintProperty(id, 'fill-opacity', 0); } catch (e) {}
      try { m.setLayoutProperty(id, 'visibility', 'none'); } catch (e) {}
    }
    // Z15 起只要建筑可见就同步显示投影；2D 近景同样保留建筑接地关系。
    if (!this.state.shadow || m.getZoom() < 15) {
      try { m.setPaintProperty('sh-shadow-raster', 'raster-opacity', 0); } catch (e) {}
      try { m.setLayoutProperty('sh-shadow-raster', 'visibility', 'none'); } catch (e) {}
      const source = m.getSource('sh-shadow-raster');
      try { if (source && source.pause) source.pause(); } catch (e) {}
      return;
    }
    try { m.setLayoutProperty('sh-shadow-raster', 'visibility', 'visible'); } catch (e) {}
    // 拖动参数时先维持上一张投影并即时更新浓度，新的柔化画面随后无缝替换。
    try { m.setPaintProperty('sh-shadow-raster', 'raster-opacity', this.shadowRasterOpacity()); } catch (e) {}
    const source = m.getSource('sh-shadow-raster');
    try { if (source && source.play) source.play(); } catch (e) {}
    this.scheduleBuildingShadows();
    this.scheduleShadowRaster();
  }
};
