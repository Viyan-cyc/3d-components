import {MapExperience} from '../map/map-experience.js';
// Design-reference port, not production component code. Source SHA256 b7058768ae9dcac008b942059caf885a23657c759a1f93181777f8e0e3a050b7
import maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export const buildingsMethods={
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:629
orientalPearlFeatureIds() {
    return [
      40778038, 407780382, 5209901940,
      5242706412, 5242706422, 5242706432, 5242706442, 5242706452,
      5241959032, 5241959072, 5241959112, 5241959142,
      5256172202, 5256172192, 5256172182,
      5241958792, 5241958802, 5241958812, 5241958822, 5241958832, 5241958842,
      5241958882, 5241958962, 5241958852, 5241958932, 5241958992,
      5241958350, 5241958410, 5241958360, 5241958420, 5241958400,
      5241958340, 5241958380, 5241958330, 5241958370, 5241958390,
    ];
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:642
isOrientalPearlFeature(feature, gj) {
    if (!this.assets.pearl) return false;
    const p = (gj && gj.properties) || feature.properties || {};
    const name = String(p['name:zh'] || p.name || '');
    if (/东方明珠|Oriental Pearl/i.test(name)) return true;
    const landmarkIds = this.orientalPearlFeatureIds();
    if (landmarkIds.includes(+feature.id) || +p.osm_id === 40778038) return true;
    const height = +(p.render_height ?? p.height ?? 0) || 0;
    if (height < 320 || !gj || !gj.geometry) return false;
    try {
      const center = turf.centerOfMass(gj);
      return turf.distance(turf.point([121.49517, 31.24194]), center, { units: 'meters' }) < 55;
    } catch (e) { return false; }
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:656
halicConferenceFeatureIds() {
    // OpenStreetMap 主建筑轮廓 way 250080215。
    return [250080215];
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:661
isHalicConferenceFeature(feature, gj) {
    const p = (gj && gj.properties) || feature.properties || {};
    const name = String(p['name:zh'] || p['name:tr'] || p.name || p.alt_name || '');
    if (/Haliç Kongre Merkezi|Halic Congress Center|Haliç Congress Center|哈利克会议中心/i.test(name)) return true;
    const ids = this.halicConferenceFeatureIds();
    if (ids.includes(+feature.id) || ids.includes(+p.osm_id) || ids.includes(+p.id)) return true;
    if (!gj || !gj.geometry || !/Polygon/.test(gj.geometry.type)) return false;
    try {
      // 不同瓦片源可能改写 feature id；用真实中心与大型建筑面积作稳定回退。
      const center = turf.centerOfMass(gj);
      const distance = turf.distance(turf.point([28.94010095, 41.05019608]), center, { units: 'meters' });
      return distance < 175 && turf.area(gj) > 4200;
    } catch (e) { return false; }
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:677
isHalicSitePartFeature(feature, gj) {
    if (this.isHalicConferenceFeature(feature, gj)) return true;
    if (!gj || !gj.geometry || !/Polygon/.test(gj.geometry.type)) return false;
    try {
      const bounds = turf.bbox(gj);
      // 不再依赖中心点：任何建筑或 building:part 只要与会场外包框相交就整块移除。
      // 四周额外保留约 14m 容差，清掉跨出会场轮廓、但仍从彩色模型底部露出的白色分件。
      return bounds[2] >= 28.93918 && bounds[0] <= 28.94099
        && bounds[3] >= 41.04843 && bounds[1] <= 41.05170;
    } catch (e) { return false; }
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:689
isHalicView(center) {
    const c = center || (this.map && this.map.getCenter && this.map.getCenter());
    if (!c) return false;
    const latScale = 111320;
    const lonScale = latScale * Math.cos(41.05019608 * Math.PI / 180);
    const dx = (c.lng - 28.94010095) * lonScale;
    const dy = (c.lat - 41.05019608) * latScale;
    // 会场近景标记仅用于选择完整矢量白模回退；会场自身轮廓仍由 suppressHalicBaseGeometry 精确排除。
    return dx * dx + dy * dy <= 2200 * 2200;
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:701
isHalicRegionView(center) {
    const c = center || (this.map && this.map.getCenter && this.map.getCenter());
    if (!c) return false;
    const latScale = 111320;
    const lonScale = latScale * Math.cos(41.05019608 * Math.PI / 180);
    const dx = (c.lng - 28.94010095) * lonScale;
    const dy = (c.lat - 41.05019608) * latScale;
    return dx * dx + dy * dy <= 4500 * 4500;
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1240
baseMapLabelAnchor() {
    const m = this.map;
    if (!m) return undefined;
    const ownLayers = new Set([
      'sh-districts', 'sh-shadow-raster', 'sh-shadow', 'sh-shadow-edge',
      'sh-buildings-3d', 'sh-rounded-buildings-3d', 'sh-halic-ordinary-buildings-3d',
      'sh-oriental-pearl-model-v3',
    ]);
    const layers = (m.getStyle() && m.getStyle().layers) || [];
    let lastBaseSurface = -1;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (ownLayers.has(layer.id)) continue;
      if (layer.type !== 'symbol' && layer.type !== 'custom') lastBaseSurface = i;
    }
    for (let i = lastBaseSurface + 1; i < layers.length; i++) {
      if (!ownLayers.has(layers[i].id) && layers[i].type === 'symbol') return layers[i].id;
    }
    const firstLabel = layers.find(layer => !ownLayers.has(layer.id) && layer.type === 'symbol');
    return firstLabel && firstLabel.id;
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1264
enforce3DLayerOrder() {
    const m = this.map;
    if (!m || !m.isStyleLoaded()) return;
    const labelAnchor = this.baseMapLabelAnchor();
    if (!labelAnchor || !m.getLayer(labelAnchor)) return;
    const ordered = [
      'sh-districts', 'sh-shadow-raster', 'sh-shadow', 'sh-shadow-edge',
      'sh-buildings-3d', 'sh-rounded-buildings-3d', 'sh-halic-ordinary-buildings-3d',
      'sh-oriental-pearl-model-v3',
    ];
    for (const id of ordered) {
      if (!m.getLayer(id)) continue;
      try { m.moveLayer(id, labelAnchor); } catch (e) {}
    }
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1280
addBuildings() {
    const m = this.map;
    const src = this.vecSource();
    if (!src) return;
    const layers = m.getStyle().layers || [];
    const firstSymbol = this.baseMapLabelAnchor();
    for (const L of layers) {
      if ((L['source-layer'] === 'building' || L.id.includes('building')) && L.id !== 'sh-buildings-3d' && L.id !== 'sh-shadow') {
        try { m.setLayoutProperty(L.id, 'visibility', 'none'); } catch (e) {}
      }
    }
    const h = ['coalesce', ['get', 'render_height'], ['get', 'height'], 6];
    const landmarkName = ['coalesce', ['get', 'name:zh'], ['get', 'name'], ''];
    const landmarkFeatureIds = this.orientalPearlFeatureIds();
    const landmarkPartHeights = [348, 354, 355, 407, 468];
    const sourceBuildingHeight = ['to-number', ['coalesce', ['get', 'render_height'], ['get', 'height'], 0]];
    const ordinaryBuildingFilter = !this.assets.pearl ? ["all"] : ['all',
      ['!', ['in', ['id'], ['literal', landmarkFeatureIds]]],
      // 同一建筑在不同瓦片层级可能获得不同 ID；用真实分段高度稳定排除旧东方明珠体块。
      ['!', ['in', sourceBuildingHeight, ['literal', landmarkPartHeights]]],
      ['!', ['match', landmarkName,
        ['东方明珠', '东方明珠塔', '东方明珠电视塔', '东方明珠广播电视塔', 'Oriental Pearl Tower'], true, false]],
    ];
    this._ordinaryBuildingBaseFilter = ordinaryBuildingFilter;
    const empty = { type: 'FeatureCollection', features: [] };
    // 投影使用独立的地理几何，而不是把建筑轮廓按屏幕像素整体平移。
    // 这样每个投影都能与建筑底面相连，并按建筑高度得到不同长度。
    if (!m.getSource('sh-building-shadows')) m.addSource('sh-building-shadows', { type: 'geojson', data: empty });
    if (!this._shadowCanvas) {
      this._shadowCanvas = document.createElement('canvas');
      this._shadowCanvas.id = 'shadow-'+this.instanceId;
      this._shadowCanvas.width = 1024;
      this._shadowCanvas.height = 1024;
      // CanvasSource 在部分浏览器中通过元素 ID 获取画布；放到视口外可避免离屏元素解析失败。
      Object.assign(this._shadowCanvas.style, {
        position: 'fixed', left: '-12000px', top: '-12000px', width: '1024px', height: '1024px',
        pointerEvents: 'none', opacity: '0', zIndex: '-1',
      });
      document.body.appendChild(this._shadowCanvas);
    }
    if (!m.getSource('sh-shadow-raster')) {
      const bounds = m.getBounds();
      m.addSource('sh-shadow-raster', {
        type: 'canvas', canvas: this._shadowCanvas, animate: false,
        coordinates: [
          [bounds.getWest(), bounds.getNorth()], [bounds.getEast(), bounds.getNorth()],
          [bounds.getEast(), bounds.getSouth()], [bounds.getWest(), bounds.getSouth()],
        ],
      });
    }
    if (!m.getLayer('sh-shadow-raster')) {
      m.addLayer({ id: 'sh-shadow-raster', type: 'raster', source: 'sh-shadow-raster', minzoom: 15,
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, firstSymbol);
    }
    const shadowLayers = ['sh-shadow'];
    for (const id of shadowLayers) {
      if (!m.getLayer(id)) {
        m.addLayer({ id, type: 'fill', source: 'sh-building-shadows', minzoom: 15,
          paint: { 'fill-color': '#85817a', 'fill-opacity': 0, 'fill-antialias': false } }, firstSymbol);
      }
    }
    if (!m.getLayer('sh-shadow-edge')) {
      m.addLayer({ id: 'sh-shadow-edge', type: 'line', source: 'sh-building-shadows', minzoom: 15,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#85817a', 'line-opacity': 0, 'line-width': 0, 'line-blur': 0 } }, firstSymbol);
    }
    if (!m.getSource('sh-rounded-main')) m.addSource('sh-rounded-main', { type: 'geojson', data: empty });
    if (!m.getSource('sh-halic-ordinary-buildings')) {
      const halicOrdinary = this.assets.halic || empty;
      m.addSource('sh-halic-ordinary-buildings', { type: 'geojson', data: halicOrdinary });
    }
    if (!m.getLayer('sh-buildings-3d')) {
      m.addLayer({ id: 'sh-buildings-3d', type: 'fill-extrusion', source: src, 'source-layer': 'building', minzoom: 15, filter: ordinaryBuildingFilter,
        paint: {
          'fill-extrusion-color': this.rawBuildingDepthColorExpression(),
          // 颜色与不透明度在整个过渡中保持稳定，仅高度使用缓入缓出曲线从地面生长。
          'fill-extrusion-height': this.buildingGrowthExpression(h),
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 1,
          // 开启侧面纵向渐变，使顶部附近更亮、接地处略暗，避免暗面成为整块实色。
          'fill-extrusion-vertical-gradient': this.state.buildingGradient > 0.01,
        } }, firstSymbol);
    }
    if (!m.getLayer('sh-rounded-buildings-3d')) {
      m.addLayer({ id: 'sh-rounded-buildings-3d', type: 'fill-extrusion', source: 'sh-rounded-main', minzoom: 15,
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': this.buildingDepthColorExpression(),
          'fill-extrusion-height': this.buildingGrowthExpression(['get', 'height']),
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 1,
          'fill-extrusion-vertical-gradient': this.state.buildingGradient > 0.01,
        } }, firstSymbol);
    }
    if (!m.getLayer('sh-halic-ordinary-buildings-3d')) {
      m.addLayer({ id: 'sh-halic-ordinary-buildings-3d', type: 'fill-extrusion', source: 'sh-halic-ordinary-buildings', minzoom: 15,
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': this.rawBuildingDepthColorExpression(),
          'fill-extrusion-height': this.buildingGrowthExpression(['get', 'height']),
          'fill-extrusion-base': this.buildingGrowthExpression(['coalesce', ['get', 'min_height'], 0]),
          'fill-extrusion-opacity': 1,
          'fill-extrusion-vertical-gradient': this.state.buildingGradient > 0.01,
        } }, firstSymbol);
    }
    this.addOrientalPearlModel(firstSymbol);
    // 哈利克会议中心恢复使用与周边一致的矢量白模；多轮加载时持续确认基础过滤器不再隐藏会场体块。
    for (const timer of (this._halicGeometryTimers || [])) clearTimeout(timer);
    this._halicGeometryTimers = [160, 520, 1200, 2600].map(delay =>
      this.later(() => this.suppressHalicBaseGeometry(), delay));
    // 2D line 图层不会参与建筑深度遮挡，绘制在拉伸层之后会穿透到屋顶形成长条线。
    // 轮廓关系改由建筑景深明度与真实投影表达，彻底停用这两层覆盖线。
    for (const id of ['sh-building-turn-shadow', 'sh-building-soft-edge']) {
      if (m.getLayer(id)) { try { m.removeLayer(id); } catch (e) {} }
    }
    this.enforce3DLayerOrder();
    // 自定义 3D 图层会持续请求重绘，不能只依赖可能永远不触发的 idle 事件。
    // 分阶段读取已加载瓦片，保证首次打开页面时建筑圆角与投影都能初始化。
    for (const timer of (this._initialBuildingTimers || [])) clearTimeout(timer);
    this._initialBuildingTimers = [500, 1500, 3200].map(delay =>
      this.later(() => this.refreshRoundedBuildings(), delay));
    // 投影不再等待圆角建筑计算完成；Z15 起直接从当前瓦片读取建筑并补做多次加载重试。
    for (const timer of (this._initialShadowTimers || [])) clearTimeout(timer);
    this._initialShadowTimers = [120, 420, 900, 1800].map(delay =>
      this.later(() => this.refreshBuildingShadows(), delay));
    m.once('idle', () => this.refreshRoundedBuildings());
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1409
suppressHalicBaseGeometry() {
    const m = this.map;
    const layerId = 'sh-buildings-3d';
    if (!m || !m.getLayer(layerId) || !this._ordinaryBuildingBaseFilter) return;
    if (this._halicHiddenIdsKey === 'white-simple-model') return;
    this._halicHiddenIdsKey = 'white-simple-model';
    try { m.setFilter(layerId, this._ordinaryBuildingBaseFilter); } catch (e) {}
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1418
refreshRoundedBuildings() {
    const m = this.map;
    if (!m || !turf || !m.isStyleLoaded()) return;
    if (m.getZoom() < 15) {
      this._roundToken = (this._roundToken || 0) + 1;
      this._roundedReady = false;
      this._roundedBuildingFeatures = [];
      this._roundedBuildingVersion = (this._roundedBuildingVersion || 0) + 1;
      this.scheduleBuildingShadows();
      this.applyBuildingMaterial();
      return;
    }
    const src = this.vecSource();
    if (!src || !m.getSource('sh-rounded-main')) return;
    let raw;
    try { raw = m.querySourceFeatures(src, { sourceLayer: 'building' }); } catch (e) { return; }
    const token = this._roundToken = (this._roundToken || 0) + 1;
    const main = [], seen = new Set();
    const cache = this._roundedCache || (this._roundedCache = new Map());
    if (cache.size > 5000) cache.clear();
    const viewCenter = m.getCenter();
    const viewBearing = m.getBearing() * Math.PI / 180;
    const viewEast = Math.sin(viewBearing);
    const viewNorth = Math.cos(viewBearing);
    const metersPerDegreeLon = 111320 * Math.cos(viewCenter.lat * Math.PI / 180);
    let index = 0;
    const schedule = fn => this.idle(fn);
    const work = (deadline) => {
      if (token !== this._roundToken || !this.map || !this.map.isStyleLoaded()) return;
      let processed = 0;
      while (index < raw.length && main.length < 800 && (processed < 24 || deadline.timeRemaining() > 3)) {
        const feature = raw[index++];
        processed++;
        const gj = feature.toJSON ? feature.toJSON() : { type: 'Feature', properties: feature.properties || {}, geometry: feature.geometry };
        if (!gj.geometry || !/Polygon/.test(gj.geometry.type)) continue;
        if (this.isOrientalPearlFeature(feature, gj) || this.isHalicSitePartFeature(feature, gj)) continue;
        const p = gj.properties || {};
        const height = Math.max(3, +(p.render_height ?? p.height ?? 6) || 6);
        let box, bounds;
        try {
          bounds = turf.bbox(gj);
          box = bounds.map(v => v.toFixed(5)).join(',');
        } catch (e) { continue; }
        const key = `${feature.id ?? p.osm_id ?? p.id ?? ''}:${box}:${height}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // 地图朝向为 0° 时，画面北侧是远景；旋转后随 bearing 同步更新景深方向。
        const centerLon = (bounds[0] + bounds[2]) * 0.5;
        const centerLat = (bounds[1] + bounds[3]) * 0.5;
        const eastMeters = (centerLon - viewCenter.lng) * metersPerDegreeLon;
        const northMeters = (centerLat - viewCenter.lat) * 111320;
        const viewDepth = eastMeters * viewEast + northMeters * viewNorth;
        let stableHash = 0;
        for (let i = 0; i < key.length; i++) stableHash = ((stableHash * 31) + key.charCodeAt(i)) >>> 0;
        // 镜头深度决定主层级；稳定的极小错层负责分开深度接近的相邻楼体，不产生随机闪烁。
        const localOffset = ((stableHash % 3) - 1) * 0.62;
        const depthTone = Math.max(0, Math.min(4, Math.round(2 + viewDepth / 360 + localOffset)));
        const cached = cache.get(key);
        if (cached) {
          main.push({ ...cached, properties: { ...cached.properties, ...p, height, depthTone } });
          continue;
        }
        try {
          // 只生成单层圆角主体，不叠加屋顶层。倒角半径由 1.8m 提高到 3.4m，
          // 正负缓冲仍保持 0.6m 的净差值，因此转角更圆润但建筑占地不会明显膨胀。
          const expanded = turf.buffer(gj, 3.4, { units: 'meters', steps: 4 });
          const rounded = turf.buffer(expanded, -2.8, { units: 'meters', steps: 4 }) || gj;
          const output = { ...rounded, properties: { ...p, height, depthTone } };
          // 缓存几何与源属性；景深色阶在每次镜头收尾时重新写入，旋转后仍保持正确前后关系。
          cache.set(key, { ...rounded, properties: { ...p, height } });
          main.push(output);
        } catch (e) {}
      }
      if (index < raw.length && main.length < 800) {
        schedule(work);
        return;
      }
      if (token !== this._roundToken) return;
      const source = this.map.getSource('sh-rounded-main');
      if (!source) return;
      source.setData({ type: 'FeatureCollection', features: main });
      this._roundedBuildingFeatures = main;
      this._roundedBuildingVersion = (this._roundedBuildingVersion || 0) + 1;
      // Z15 起准备投影数据；圆角白模仍在近景层级启用，避免远景额外负担。
      // Z15 起一旦圆角数据准备完成就接管显示，避免会场无名称分件在 Z15–Z16.2 暂时露出。
      this._roundedReady = this.map.getZoom() >= 15;
      this.scheduleBuildingShadows();
      this.applyBuildingMaterial();
    };
    schedule(work);
  }
};
