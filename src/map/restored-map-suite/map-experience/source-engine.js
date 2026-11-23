import {GeoJSONUploads} from '../../geojson-upload';
import {queryBuildings} from '../../query-buildings';
// Source migration: map-experience-v297 HTML lines 273–2680. See engineering.md.
// This compatibility engine is JavaScript; the public TypeScript boundary is checked separately.
export function createSourceEngine(config, libraries) {
 const uploads=new GeoJSONUploads();
 const buildingListeners=new Set();
 const publishBuildings=revision=>{
   for(const notify of [...buildingListeners]){
     try{notify(revision);}catch(error){console.warn('[map-experience] Building commit listener failed',error);}
   }
 };
 let disposed=false; const timers=new Set(),frames=new Set(),idles=new Set();
 const {maplibregl,turf}=libraries;
 const setTimeout=(fn,ms,...args)=>{if(disposed)return 0;const id=globalThis.setTimeout(()=>{timers.delete(id);if(!disposed)fn(...args);},ms);timers.add(id);return id;};
 const clearTimeout=id=>{timers.delete(id);globalThis.clearTimeout(id);};
 const requestAnimationFrame=fn=>{if(disposed)return 0;const id=globalThis.requestAnimationFrame(t=>{frames.delete(id);if(!disposed)fn(t);});frames.add(id);return id;};
 const cancelAnimationFrame=id=>{frames.delete(id);globalThis.cancelAnimationFrame(id);};
 const env={...libraries, ...config.assets,performance:globalThis.performance,setTimeout,requestIdleCallback:globalThis.requestIdleCallback?((fn,opts)=>{if(disposed)return 0;const id=globalThis.requestIdleCallback(d=>{idles.delete(id);if(!disposed)fn(d);},opts);idles.add(id);return id;}):undefined};
class SourceEngine {
  mapRef = {current: config.container};
  constructor(){ this.config=config; Object.assign(this.state,config.parameters); }
  setState(p, cb){ if(disposed)return; Object.assign(this.state,p); config.onChange?.({...this.state}); cb?.(); }

  HALIC_BUILDINGS = [
    { id: 'building01', label: '建筑1 · 西端绿顶翼楼' },
    { id: 'building02', label: '建筑2 · 西侧红瓦长厅' },
    { id: 'building03', label: '建筑3 · 中央八角厅' },
    { id: 'building04', label: '建筑4 · 八角厅侧一层辅楼' },
    { id: 'building05', label: '建筑5 · 中央三角门厅' },
    { id: 'building06', label: '建筑6 · Sadabad侧一层辅楼' },
    { id: 'building07', label: '建筑7 · Sadabad双塔主馆' },
    { id: 'building08', label: '建筑8 · 东侧九孔拱廊' },
    { id: 'building09', label: '建筑9 · 东端尖拱附楼' },
  ];

  PRESETS = [
    // OpenFreeMap / OpenStreetMap 使用 WGS84；东方明珠锚点取 OSM 建筑 way 40778038 的中心。
    { name: '东方明珠', lng: 121.49517, lat: 31.24194, zoom: 16.0, offsetY: 120 },
    { name: '上海中心', lng: 121.5051, lat: 31.2336 },
    { name: '外滩', lng: 121.4900, lat: 31.2400 },
    { name: '人民广场', lng: 121.4737, lat: 31.2304 },
    { name: '豫园', lng: 121.4920, lat: 31.2270 },
    { name: '虹桥站', lng: 121.3200, lat: 31.1940 },
    // Haliç Congress Center（Haliç Kongre Merkezi），建筑中心点取 OSM way 250080215。
    { name: '土耳其哈利克会议中心', lng: 28.94010095, lat: 41.05008828, zoom: 17.2, offsetY: 52 },
  ];

  state = (() => {
    let s = {};
    const halicLayoutVersion = 'v4.2-hunyuan-integrated-1';
    const halicModelVersion = 'v4.2-hunyuan-integrated-1';
    const sameHalicModel = s.halicModelVersion === halicModelVersion;
    const pearlModelVersion = 'v3.0-hunyuan-assisted-1';
    const samePearlModel = s.pearlModelVersion === pearlModelVersion;
    return {
      // v2.1：按最新面板截图更新深色二维配色；2D/3D 切换保持当前视距。
      ground: s.ground ?? '#eff2f6',
      road: s.road ?? '#eaedf1',
      roadOutline: s.roadOutline ?? '#eff2f6',
      roadOutlineWidth: s.roadOutlineWidth ?? 0,
      road3DDarken: s.road3DDarken ?? 0.05,
      water: s.water ?? '#cee3fd',
      green: s.green ?? '#86ea61',
      greenParkOpacity: s.greenParkOpacity ?? 0.5,
      greenWoodOpacity: s.greenWoodOpacity ?? 0.49,
      greenGrassOpacity: s.greenGrassOpacity ?? 0.28,
      greenOtherOpacity: s.greenOtherOpacity ?? 0.42,
      building: s.building ?? '#ffffff',
      buildingGlow: s.buildingGlow ?? 1,
      buildingShadeStrength: s.buildingShadeStrength ?? 0.2,
      buildingGradient: s.buildingGradient ?? 0.35,
      buildingTopLight: s.buildingTopLight ?? 1,
      buildingBottomLight: s.buildingBottomLight ?? 1,
      buildingFillLight: s.buildingFillLight ?? 1,
      buildingEdgeShadow: s.buildingEdgeShadow ?? 1,
      // v3.0 切换到纯净米制资产，并清除旧版独立强补光，默认完全跟随普通白模的方向光。
      pearlColor: samePearlModel ? (s.pearlColor ?? '#ffffff') : '#ffffff',
      pearlBrightness: samePearlModel ? (s.pearlBrightness ?? 4) : 4,
      pearlGlow: samePearlModel ? (s.pearlGlow ?? 0.02) : 0.02,
      pearlRoughness: samePearlModel ? (s.pearlRoughness ?? 0.92) : 0.92,
      pearlFillLight: samePearlModel ? (s.pearlFillLight ?? 0) : 0,
      pearlLightMatch: samePearlModel ? (s.pearlLightMatch ?? 1) : 1,
      pearlModelVersion,
      // v4.2 使用混元生成的一体化单网格与内置贴图；白色色调完整保留贴图原色。
      halicStoneColor: sameHalicModel ? (s.halicStoneColor ?? '#ffffff') : '#ffffff',
      halicRoofColor: sameHalicModel ? (s.halicRoofColor ?? '#ffffff') : '#ffffff',
      halicMetalColor: sameHalicModel ? (s.halicMetalColor ?? '#ffffff') : '#ffffff',
      halicGlassColor: sameHalicModel ? (s.halicGlassColor ?? '#ffffff') : '#ffffff',
      halicPlantColor: sameHalicModel ? (s.halicPlantColor ?? '#ffffff') : '#ffffff',
      halicTextureBrightness: sameHalicModel ? (s.halicTextureBrightness ?? 1) : 1,
      halicTextureSaturation: sameHalicModel ? (s.halicTextureSaturation ?? 1) : 1,
      halicTextureContrast: sameHalicModel ? (s.halicTextureContrast ?? 1) : 1,
      halicRoughness: sameHalicModel ? (s.halicRoughness ?? 0.78) : 0.78,
      halicBrightness: sameHalicModel ? (s.halicBrightness ?? 1.16) : 1.16,
      // 混元前排单体资产已经统一为米制比例与稳定朝向；切换模型版本时重置旧变换。
      halicModelScale: sameHalicModel ? (s.halicModelScale ?? 0.72) : 0.72,
      halicRotation: sameHalicModel ? (s.halicRotation ?? 0) : 0,
      halicOffsetEast: sameHalicModel ? (s.halicOffsetEast ?? 0) : 0,
      halicOffsetNorth: sameHalicModel ? (s.halicOffsetNorth ?? 0) : 0,
      halicOffsetHeight: sameHalicModel ? (s.halicOffsetHeight ?? 0) : 0,
      halicModelVersion,
      // v2.90：首次载入紧凑排布时清除旧版逐栋位移，避免旧设置重新拉开建筑；之后继续独立保存。
      halicSelectedBuilding: s.halicSelectedBuilding ?? 'building01',
      halicLayoutVersion,
      halicBuildingEdits: s.halicLayoutVersion === halicLayoutVersion && s.halicBuildingEdits && typeof s.halicBuildingEdits === 'object' ? s.halicBuildingEdits : {},
      skyColor: s.skyColor ?? '#c2e3ff',
      lightColor: s.lightColor ?? '#ffffff',
      intensity: s.intensity ?? 0,
      azimuth: s.azimuth ?? 164,
      altitude: s.altitude ?? 45,
      shadow: s.shadow ?? true,
      shadowColor: s.shadowColor ?? '#777a7e',
      shadowStrength: s.shadowStrength ?? 0.04,
      shadowRange: s.shadowRange ?? 3.35,
      shadowSoftness: s.shadowSoftness ?? 0,
      districts: s.districts ?? false,
      placeColor: s.placeColor ?? '#c2c2c2',
      roadMajorColor: s.roadMajorColor ?? '#9e9e9e',
      roadMinorColor: s.roadMinorColor ?? '#999999',
      roadLabelDensity: s.roadLabelDensity ?? 0.05,
      labelHalo: s.labelHalo ?? '#ffffff',
      labelSize: s.labelSize ?? 0.65,
      bearing: s.bearing ?? 0,
      zoom: s.zoom ?? 11,
      viewMode: s.viewMode ?? ((s.zoom ?? 11) >= 16.35 ? '3d' : '2d'),
      pitch: s.pitch ?? 45,
      themeMode: s.themeMode ?? 'light',
      presets: [],
      schemeName: '',
      collapsed: false,
      query: '',
      searchStatus: '',
    };
  })();

  save() {}

  componentDidMount() { this._tries = 0; this.waitForLib(); }
  componentWillUnmount() {
    clearTimeout(this._pearlLoadTimer);
    clearTimeout(this._pitchEndTimer);
    clearTimeout(this._shadowGeometryTimer);
    clearTimeout(this._transitionShadowTimer);
    clearTimeout(this._shadowRasterTimer);
    clearTimeout(this._shadowCanvasPauseTimer);
    for (const timer of (this._initialBuildingTimers || [])) clearTimeout(timer);
    for (const timer of (this._initialShadowTimers || [])) clearTimeout(timer);
    for (const timer of (this._halicGeometryTimers || [])) clearTimeout(timer);
    if (this._pitchFrame) cancelAnimationFrame(this._pitchFrame);
    if (this.map) this.map.remove();
    if (this._shadowCanvas && this._shadowCanvas.parentNode) this._shadowCanvas.parentNode.removeChild(this._shadowCanvas);
  }
  waitForLib() {
    if (env.maplibregl && env.turf) { this.initMap(); return; }
    if (this._tries++ > 120) return;
    setTimeout(() => this.waitForLib(), 100);
  }

  // 2D 始终保持俯视，3D 使用用户设置的俯仰角；缩放不再擅自切换视图模式。
  targetPitch() {
    return this.state.viewMode === '3d' ? this.state.pitch : 0;
  }

  initMap() {
    if (maplibregl.Map.prototype.__mapBuildingGrowthAdapter !== 1) throw new Error('MapExperience requires the bundled @a3d/a3d-components/map-adapter renderer');
    const map = new maplibregl.Map({
      container: this.mapRef.current,
      style: config.style,
      center: config.center,
      zoom: this.state.zoom,
      pitch: this.targetPitch(),
      bearing: this.state.bearing,
      // 允许跨洲定位在动画中退到全球视野；面板缩放仍从 Z10 起，不改变日常上海地图操作范围。
      minZoom: 2.2,
      maxZoom: 20,
      maxPitch: 75,
      antialias: true,
      attributionControl: true,
      preserveDrawingBuffer: true,
      pixelRatio: Math.min(globalThis.devicePixelRatio || 1,2),
      localIdeographFontFamily: "'PingFang SC','Noto Sans CJK SC','Microsoft YaHei',sans-serif",
    });
    this.map = map;
    // A per-draw factor stays tied to the camera, not to a cached tile's zoom.
    const growthLayers = new Set(['sh-buildings-3d', 'sh-rounded-buildings-3d',
      'sh-rounded-buildings-3d-next', 'sh-rounded-buildings-3d-retained',
      'sh-rounded-buildings-3d-next-retained', 'sh-halic-ordinary-buildings-3d']);
    map.__mapBuildingGrowth = id => growthLayers.has(id)
      ? this.ordinaryBuildingGrowthScale(map.getZoom()) : 1;
    
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    // A rounded snapshot only owns the camera revision it was built for.
    // Never leave the vector fallback hidden while entering a different viewport.
    map.on('movestart', () => {
      if(!map.getStyle()?.layers)return;
      this._cancelRounded?.();
      this._roundToken=(this._roundToken||0)+1;
      this._roundedReady=false;
      this.applyBuildingMaterial();
    });
    map.on('sourcedata', event => {
      if(!map.getStyle()?.layers || event.sourceDataType!=='content' || event.sourceId!==this.vecSource() || !event.isSourceLoaded || map.isMoving())return;
      clearTimeout(this._roundSourceTimer);
      this._roundSourceTimer=setTimeout(async()=>{
        const token=this._roundToken;
        const raw=map.querySourceFeatures(this.vecSource(),{sourceLayer:'building'});
        const signature=await this.roundedSourceSignature(raw,()=>disposed||this.map!==map||token!==this._roundToken||map.isMoving());
        if(signature!==null&&signature!==this._roundedSourceSignature)this.refreshRoundedBuildings();
      },100);
    });

    map.on('style.load', () => {
      this.applyChinese();
      this._worldLabelZoomRanges = {};
      this.tuneLabels();
      this.addBuildings();
      this.addDistrictBoundaries();
      this.enforce3DLayerOrder();
      this._worldGroundZoomRanges = {};
      this.applyColors();
      this.applySky();
      this.applyLight();
      this.applyShadow();
      this.applyDistricts();
      this.hideRoadArrows();
      this.applyLabelColors();
      this.applyLabelSize();
      this.applyRoadLabelDensity();
    });

    map.on('zoom', () => {
      // 缩放只改变观察距离，模式与俯仰角由独立的 2D/3D 控件管理。
      // Zoom preserves the current pitch; a separately saved 3D target is
      // applied by explicit mode/pitch controls, not incidental map events.
      const closeBuildings = map.getZoom() >= 15;
      if (closeBuildings !== this._closeBuildings) {
        this._closeBuildings = closeBuildings;
        this.applyBuildingMaterial();
        // 建筑与投影共用 Z15 阈值；跨过阈值时立即同步显隐，不等待下一次 moveend。
        this.applyShadow();
      }
      // 建筑由缩放连续生长时，投影透明度逐帧跟随同一进度；几何以较低频率更新，兼顾同步感和手机性能。
      if (this.state.shadow && map.getZoom() >= 15) {
        try { map.setPaintProperty('sh-shadow-raster', 'raster-opacity', this.shadowRasterOpacity()); } catch (e) {}
        this.scheduleTransitionShadows();
      }
      const now = Date.now();
      if (!this._zt || now - this._zt > 100) { this._zt = now; this.setState({ zoom: map.getZoom() }); }
    });
    map.on('rotate', () => { const now = Date.now(); if (!this._rt || now - this._rt > 120) { this._rt = now; this.setState({ bearing: map.getBearing() }); } });
    map.on('pitch', () => {
      if (this.state.viewMode !== '3d') return;
      if (this._settingPitch || this._pitchAdjusting || this._flying) return;
      const now = Date.now();
      if (!this._pt || now - this._pt > 80) { this._pt = now; this.setState({ pitch: map.getPitch() }); }
    });
    map.on('moveend', () => {
      const completedFlight = this._flying;
      this._flying = false;
      // 俯仰滑块拖动时会连续产生 moveend；跳过建筑刷新与存储，待拖动停止后统一收尾。
      if (this._pitchAdjusting) return;
      // 跨洲转场第一段故意保持俯视，由专用收尾动画恢复 3D 俯仰，避免两个俯仰动画互相抢占。
      if (this._locationTransitFlat) { this._locationTransitFlat = false; return; }
      // 收尾时把俯仰角精确贴合目标，抹掉帧间残差（贴合时不再二次动画，避免抖动）
      const tp = this.targetPitch();
      if (completedFlight && !this._settingPitch && Math.abs(tp - map.getPitch()) > 0.6) {
        this._flying = true;
        map.easeTo({ pitch: tp, duration: 320 });
      }
      this.setState({ zoom: map.getZoom(), bearing: map.getBearing() });
      this.refreshRoundedBuildings();
      this.suppressHalicBaseGeometry();
      this.save();
    });
  }

  adjust(hex, amt) {
    let c = String(hex).replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    let r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    const f = amt < 0 ? (v) => Math.max(0, Math.round(v * (1 + amt))) : (v) => Math.round(v + (255 - v) * amt);
    return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  mix(a, b, t) {
    const p = (h) => { let c = String(h).replace('#', ''); if (c.length === 3) c = c.split('').map(x => x + x).join(''); return [parseInt(c.slice(0,2),16), parseInt(c.slice(2,4),16), parseInt(c.slice(4,6),16)]; };
    const A = p(a), B = p(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  vecSource() {
    const sources = this.map.getStyle().sources || {};
    if (sources.openmaptiles) return 'openmaptiles';
    return Object.keys(sources).find(k => sources[k].type === 'vector');
  }

  materialBuildingColor() {
    return this.mix(this.state.building, '#ffffff', this.state.buildingGlow * 0.28);
  }

  // 用同一白模基色生成克制的景深明度阶梯：近景对比更强，远景逐渐提亮。
  // 阶梯宽度复用“转折阴影强度”，不增加新的面板参数，也避免暗面再次融合成整块灰色。
  buildingDepthPalette() {
    const base = this.materialBuildingColor();
    const edge = Math.max(0, Math.min(1, this.state.buildingEdgeShadow));
    const shade = Math.max(0, Math.min(1, this.state.buildingShadeStrength));
    // 0% 表示真正的低反差白模：景深错层只保留约 0.3% 的微弱差异。
    // 随暗面强度提高再恢复原有的前后明度阶梯，默认值附近的层次保持不变。
    const shadeResponse = Math.pow(shade, 0.72);
    const spread = 0.003 + shadeResponse * (0.06 + edge * 0.025 + shade * 0.02);
    return [
      this.adjust(base, -spread * 0.9),
      this.adjust(base, -spread * 0.62),
      this.adjust(base, -spread * 0.38),
      this.adjust(base, -spread * 0.18),
      base,
    ];
  }

  // 圆角建筑带有按当前镜头深度计算的 depthTone，保证背光面也能看清前后层级。
  buildingDepthColorExpression() {
    const tones = this.buildingDepthPalette();
    return ['match', ['to-number', ['coalesce', ['get', 'depthTone'], 2]],
      0, tones[0], 1, tones[1], 3, tones[3], 4, tones[4], tones[2]];
  }

  // 圆角数据尚未准备好时，先按真实建筑高度做轻微明度错层，避免 Z15 初次出现时变成同色块。
  rawBuildingDepthColorExpression() {
    const tones = this.buildingDepthPalette();
    const height = ['to-number', ['coalesce', ['get', 'render_height'], ['get', 'height'], 6]];
    return ['step', height,
      tones[2], 24, tones[1], 45, tones[3], 75, tones[0], 110, tones[4], 180, tones[1], 280, tones[3]];
  }

  buildingTurnShadowColor() {
    const shaded = this.adjust(this.materialBuildingColor(), -0.32);
    return this.mix(shaded, this.state.shadowColor, 0.18);
  }

  landmarkBuildingColor() {
    const base = this.materialBuildingColor();
    return ['match', ['get', 'tone'],
      'light', this.mix(base, '#ffffff', 0.12),
      'shade', this.adjust(base, -0.055),
      base];
  }

  // 东方明珠专用低精度白模：用分段圆柱和阶梯球带表达主要体块，不增加纹理与细碎构件。
  orientalPearlData() {
    const center = [121.49517, 31.24194];
    const features = [];
    const addCircle = (at, radius, base, height, role, tone = 'main', steps = 24) => {
      const f = turf.circle(at, radius, { units: 'meters', steps });
      f.properties = { base, height, role, tone, landmark: 'oriental-pearl' };
      features.push(f);
    };
    const addBands = (bands, role) => {
      for (const [base, height, radius, tone] of bands) addCircle(center, radius, base, height, role, tone || 'main', 28);
    };

    // 基座与三柱支撑。
    addCircle(center, 33, 0, 8, 'podium', 'shade', 28);
    addCircle(center, 26, 8, 14, 'podium', 'main', 28);
    addCircle(center, 19, 14, 20, 'podium', 'light', 28);
    for (const bearing of [20, 140, 260]) {
      const at = turf.destination(turf.point(center), 0.014, bearing, { units: 'kilometers' }).geometry.coordinates;
      addCircle(at, 4.2, 14, 128, 'support-column', 'shade', 18);
    }

    // 核心塔身贯穿下球体，确保各层级结构连续。
    addCircle(center, 7.2, 18, 220, 'core-shaft', 'main', 24);
    addBands([
      [42, 54, 13, 'shade'], [54, 67, 21], [67, 81, 27, 'light'],
      [81, 95, 30, 'light'], [95, 108, 27], [108, 120, 21], [120, 130, 13, 'shade'],
    ], 'lower-sphere');
    addCircle(center, 33, 78, 83, 'lower-deck-ring', 'light', 30);
    addCircle(center, 31, 94, 98, 'lower-deck-ring', 'shade', 30);

    // 中段塔身、上球体与观景环。
    addCircle(center, 7.4, 126, 244, 'middle-shaft', 'main', 24);
    addCircle(center, 10.5, 164, 169, 'shaft-transition', 'shade', 26);
    addBands([
      [214, 224, 8, 'shade'], [224, 236, 14], [236, 249, 20, 'light'],
      [249, 263, 21, 'light'], [263, 276, 15], [276, 286, 8, 'shade'],
    ], 'upper-sphere');
    addCircle(center, 23.5, 246, 252, 'upper-deck-ring', 'light', 30);

    // 上部塔冠、小球体和逐级收分的天线。
    addCircle(center, 5.2, 280, 336, 'upper-shaft', 'main', 22);
    addCircle(center, 8.5, 300, 305, 'crown-ring', 'shade', 26);
    addBands([
      [318, 325, 5, 'shade'], [325, 333, 9], [333, 342, 11, 'light'],
      [342, 351, 9], [351, 358, 5, 'shade'],
    ], 'space-capsule');
    addCircle(center, 3, 352, 426, 'antenna-mast', 'main', 18);
    addCircle(center, 2.4, 426, 440, 'antenna-taper', 'shade', 18);
    addCircle(center, 1.8, 440, 452, 'antenna-taper', 'main', 16);
    addCircle(center, 1.15, 452, 462, 'antenna-taper', 'light', 14);
    addCircle(center, 0.65, 462, 468, 'antenna-tip', 'light', 12);
    return { type: 'FeatureCollection', features };
  }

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
  }

  isOrientalPearlFeature(feature, gj) {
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
  }

  halicConferenceFeatureIds() {
    // OpenStreetMap 主建筑轮廓 way 250080215。
    return [250080215];
  }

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
  }

  // 主轮廓内部还存在多个无名称的 building / building:part，要作为同一会场资产整体清理。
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
  }

  isHalicView(center) {
    const c = center || (this.map && this.map.getCenter && this.map.getCenter());
    if (!c) return false;
    const latScale = 111320;
    const lonScale = latScale * Math.cos(41.05019608 * Math.PI / 180);
    const dx = (c.lng - 28.94010095) * lonScale;
    const dy = (c.lat - 41.05019608) * latScale;
    // 会场近景标记仅用于选择完整矢量白模回退；会场自身轮廓仍由 suppressHalicBaseGeometry 精确排除。
    return dx * dx + dy * dy <= 2200 * 2200;
  }

  // 哈利克周边补充白模覆盖到会场约 4.5km 内；跨洲切回上海时完全停用，避免额外渲染负担。
  isHalicRegionView(center) {
    const c = center || (this.map && this.map.getCenter && this.map.getCenter());
    if (!c) return false;
    const latScale = 111320;
    const lonScale = latScale * Math.cos(41.05019608 * Math.PI / 180);
    const dx = (c.lng - 28.94010095) * lonScale;
    const dy = (c.lat - 41.05019608) * latScale;
    return dx * dx + dy * dy <= 4500 * 4500;
  }

  applySky() {
    const m = this.map;
    if (!m) return;
    const color = this.state.skyColor;
    // MapLibre 5.6+ 原生天空；保留容器背景作为脚本加载或低俯仰时的安全回退。
    if (this.mapRef.current) this.mapRef.current.style.backgroundColor = color;
    if (typeof m.setSky !== 'function') return;
    try {
      m.setSky({
        'sky-color': color,
        'sky-horizon-blend': 0.28,
        'horizon-color': this.mix(color, '#ffffff', 0.62),
        'horizon-fog-blend': 0.12,
        'fog-color': this.mix(color, '#ffffff', 0.78),
        'fog-ground-blend': 0.2,
        'atmosphere-blend': 0,
      });
    } catch (e) {}
  }

  // 完整恢复 v2.23：建筑高度由 Z15→Z16.35 的缩放进度直接驱动。
  ordinaryBuildingHeightScale() { return 0.5; }

  buildingGrowthExpression(height) {
    // User-confirmed design rule: ordinary buildings display 50% source height.
    return ['*', height, this.ordinaryBuildingHeightScale()];
  }

  // 渲染器、扫光及投影统一使用当前相机的数值进度，不参与瓦片高度缓存。
  ordinaryBuildingGrowthScale(zoom) {
    const progress = Math.max(0, Math.min(1, (zoom - 15) / 1.35));
    let parameter = progress;
    for (let i = 0; i < 6; i++) {
      const inverse = 1 - parameter;
      const x = 3 * inverse * inverse * parameter * 0.22
        + 3 * inverse * parameter * parameter * 0.36
        + parameter * parameter * parameter;
      const derivative = 3 * inverse * inverse * 0.22
        + 6 * inverse * parameter * (0.36 - 0.22)
        + 3 * parameter * parameter * (1 - 0.36);
      if (Math.abs(derivative) < 0.00001) break;
      parameter = Math.max(0, Math.min(1, parameter - (x - progress) / derivative));
    }
    const inverse = 1 - parameter;
    const eased = 3 * inverse * inverse * parameter * 0.61
      + 3 * inverse * parameter * parameter
      + parameter * parameter * parameter;
    return 0.08 + eased * 0.92;
  }

  // 东方明珠保持 v2.23 的缓动和地面轴心，但单独在 Z15→Z16.05 完成，较普通建筑缩短约 22%。
  buildingGrowthScale(zoom) {
    const progress = Math.max(0, Math.min(1, (zoom - 15) / 1.05));
    let parameter = progress;
    for (let i = 0; i < 6; i++) {
      const inverse = 1 - parameter;
      const x = 3 * inverse * inverse * parameter * 0.22
        + 3 * inverse * parameter * parameter * 0.36
        + parameter * parameter * parameter;
      const derivative = 3 * inverse * inverse * 0.22
        + 6 * inverse * parameter * (0.36 - 0.22)
        + 3 * parameter * parameter * (1 - 0.36);
      if (Math.abs(derivative) < 0.00001) break;
      parameter = Math.max(0, Math.min(1, parameter - (x - progress) / derivative));
    }
    const inverse = 1 - parameter;
    const eased = 3 * inverse * inverse * parameter * 0.61
      + 3 * inverse * parameter * parameter
      + parameter * parameter * parameter;
    return 0.08 + eased * 0.92;
  }

  // 保留用户设置的 2D 道路色，仅在进入 3D 时按同一镜头进度渐变加深。
  roadTransitionColor(baseColor) {
    if (this.state.viewMode !== '3d') return baseColor;
    const strength = Math.max(0, Math.min(1, this.state.road3DDarken));
    const darkColor = this.adjust(baseColor, -strength);
    return ['interpolate', ['cubic-bezier', 0.22, 0.61, 0.36, 1], ['zoom'],
      15, baseColor,
      16, darkColor];
  }

  // v3.0 地标资产：真实比例骨架 + 混元轮廓辅助；材质和方向光与普通建筑统一。
  addOrientalPearlModel(beforeId) {
    const m = this.map;
    const id = 'sh-oriental-pearl-model-v3';
    if (!m || m.getLayer(id)) return;
    // Assets are injected once; absence means no landmark, not a delayed global script.
    if (!env.ORIENTAL_PEARL_GLB_V3_BASE64) return;
    if (!env.THREE || !env.GLTFLoader || !env.ORIENTAL_PEARL_GLB_V3_BASE64) {
      this._pearlLoadAttempts = (this._pearlLoadAttempts || 0) + 1;
      if (this._pearlLoadAttempts > 150) return;
      clearTimeout(this._pearlLoadTimer);
      this._pearlLoadTimer = setTimeout(() => this.addOrientalPearlModel(beforeId), 80);
      return;
    }
    this._pearlLoadAttempts = 0;

    const THREE = env.THREE;
    const owner = this;
    const origin = maplibregl.MercatorCoordinate.fromLngLat([121.49517, 31.24194], 0);
    const transform = {
      x: origin.x, y: origin.y, z: origin.z,
      // Blender v3.0 资产直接使用米制 468m 原型，不再二次补偿缩放。
      scale: origin.meterInMercatorCoordinateUnits(),
      // glTF 使用 Y-up，旋转到地图的 Z-up 坐标系。
      rotateX: Math.PI / 2, rotateY: 0, rotateZ: 0,
    };
    const layer = {
      id, type: 'custom', renderingMode: '3d',
      materials: [], meshes: [], model: null, ready: false, removed: false,

      syncStyle() {
        if (!this.materials.length) return;
        const color = new THREE.Color(owner.state.pearlColor);
        const glow = Math.max(0, Math.min(1, owner.state.pearlGlow));
        const roughness = Math.max(0.35, Math.min(1, owner.state.pearlRoughness));
        const match = Math.max(0, Math.min(1, owner.state.pearlLightMatch));
        const fillOffset = Math.max(-1, Math.min(1, owner.state.pearlFillLight));
        const gradient = Math.max(0, Math.min(1, owner.state.buildingGradient));
        const shadeStrength = Math.max(0, Math.min(1, owner.state.buildingShadeStrength));
        const topLight = Math.max(0, Math.min(1, owner.state.buildingTopLight));
        const bottomLight = Math.max(0, Math.min(1, owner.state.buildingBottomLight));
        const buildingFill = Math.max(0, Math.min(1, owner.state.buildingFillLight));
        const shadeResponse = Math.pow(shadeStrength, 0.72);
        const effectiveTopLight = 1 - (1 - topLight) * shadeResponse;
        const maxContrast = Math.min(0.88,
          (0.38 + Math.pow(owner.state.intensity, 0.82) * 0.36
            + gradient * (0.1 + shadeStrength * 0.06))
          * (1 - bottomLight * (0.05 + gradient * 0.04))
          * (1 - owner.state.buildingGlow * 0.12));
        const fillRelief = 1 - buildingFill * (0.08 + shadeStrength * 0.08);
        const verticalResidual = gradient * (1 - bottomLight) * 0.012;
        const ordinaryContrast = Math.min(0.88,
          verticalResidual + shadeResponse * maxContrast * fillRelief);
        // 100% 同步时使用普通建筑的光照反差；独立补光只作为相对偏移，仍可微调东方明珠。
        const syncedContrast = 0.34 + (ordinaryContrast - 0.34) * match;
        const effectiveFill = Math.max(0, Math.min(1,
          (0.58 + (buildingFill - 0.58) * match) + fillOffset * 0.3));
        for (const material of this.materials) {
          material.color.copy(color);
          material.emissive.copy(color);
          material.emissiveIntensity = glow * 0.045;
          material.roughness = roughness;
          material.metalness = 0;
          material.vertexColors = true;
          material.dithering = true;
          material.needsUpdate = true;
        }
        // 用顶/底参数生成同方向的纵向明度梯度，避免东方明珠像独立贴上去的深色模型。
        const bottomShade = match * gradient * shadeResponse * (1 - bottomLight) * 0.22;
        const topShade = match * gradient * shadeResponse * (1 - effectiveTopLight) * 0.09;
        for (const mesh of this.meshes) {
          const attr = mesh.geometry && mesh.geometry.getAttribute('color');
          const weights = mesh.userData.pearlHeightWeights;
          if (!attr || !weights) continue;
          for (let i = 0; i < weights.length; i++) {
            const t = weights[i];
            const v = Math.max(0.72, 1 - bottomShade * (1 - t) - topShade * t);
            attr.setXYZ(i, v, v, v);
          }
          attr.needsUpdate = true;
        }
        if (this.hemisphereLight) {
          this.hemisphereLight.color.set(owner.mix(owner.state.lightColor, '#ffffff', 0.35));
          this.hemisphereLight.groundColor.set(owner.adjust(owner.state.pearlColor, -0.12 - (1 - effectiveFill) * 0.18));
          this.hemisphereLight.intensity = 0.38 + effectiveFill * 0.22;
        }
        if (this.keyLight) {
          const az = owner.state.azimuth * Math.PI / 180;
          const alt = owner.state.altitude * Math.PI / 180;
          this.keyLight.color.set(owner.adjust(owner.state.lightColor, -(1 - effectiveTopLight) * 0.42));
          this.keyLight.intensity = 0.18 + syncedContrast * 0.75;
          this.keyLight.position.set(Math.sin(az) * Math.cos(alt), -Math.cos(az) * Math.cos(alt), Math.sin(alt)).normalize();
          if (this.fillLight) {
            this.fillLight.color.set(owner.mix(owner.state.lightColor, owner.state.pearlColor, 0.72));
            this.fillLight.intensity = 0.04 + effectiveFill * 0.18;
            this.fillLight.position.set(-Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.max(0.22, Math.sin(alt) * 0.45)).normalize();
          }
        }
        if (this.renderer) this.renderer.toneMappingExposure = Math.max(0, Math.min(4, owner.state.pearlBrightness));
        if (this.map) this.map.triggerRepaint();
      },

      onAdd(map, gl) {
        this.map = map;
        this.camera = new THREE.Camera();
        this.scene = new THREE.Scene();
        this.hemisphereLight = new THREE.HemisphereLight(0xffffff, 0xb8b8b2, 0.5);
        this.keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
        this.fillLight = new THREE.DirectionalLight(0xd9d9d4, 0.26);
        this.scene.add(this.hemisphereLight, this.keyLight, this.fillLight);

        const raw = atob(env.ORIENTAL_PEARL_GLB_V3_BASE64);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        const loader = new env.GLTFLoader();
        loader.parse(bytes.buffer, '', (gltf) => {
          const originalGeometries=new Set(),originalMaterials=new Set(),originalTextures=new Set();
          gltf.scene.traverse(o=>{if(o.geometry)originalGeometries.add(o.geometry);for(const material of (Array.isArray(o.material)?o.material:[o.material]))if(material){originalMaterials.add(material);for(const value of Object.values(material))if(value?.isTexture)originalTextures.add(value);}});
          const releaseOriginal=()=>{originalGeometries.forEach(g=>g.dispose());originalMaterials.forEach(m=>m.dispose());originalTextures.forEach(t=>t.dispose());};
          if(disposed||this.removed){releaseOriginal();return;}
          this.model = gltf.scene;
          this.model.name = '东方明珠_混元辅助细化_v3.0';
          // 将模型轴心准确移到最低点所在的地面平面，三轴缩放时建筑不会向地下收缩或悬浮。
          const bounds = new THREE.Box3().setFromObject(this.model);
          if (Number.isFinite(bounds.min.y)) this.model.position.y -= bounds.min.y;
          this.model.updateMatrixWorld(true);
          const groundedBounds = new THREE.Box3().setFromObject(this.model);
          const heightSpan = Math.max(0.001, groundedBounds.max.y - groundedBounds.min.y);
          const vertex = new THREE.Vector3();
          this.model.traverse((obj) => {
            if (!obj.isMesh) return;
            if (obj.geometry) {
              obj.geometry = obj.geometry.clone();
              if (!obj.geometry.getAttribute('normal')) obj.geometry.computeVertexNormals();
              obj.geometry.normalizeNormals();
              const position = obj.geometry.getAttribute('position');
              if (position) {
                const weights = new Float32Array(position.count);
                const colors = new Float32Array(position.count * 3);
                for (let i = 0; i < position.count; i++) {
                  vertex.fromBufferAttribute(position, i).applyMatrix4(obj.matrixWorld);
                  weights[i] = Math.max(0, Math.min(1, (vertex.y - groundedBounds.min.y) / heightSpan));
                  colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 1;
                }
                obj.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
                obj.userData.pearlHeightWeights = weights;
              }
            }
            const material = new THREE.MeshStandardMaterial({
              color: owner.state.pearlColor, roughness: owner.state.pearlRoughness, metalness: 0,
              emissive: owner.state.pearlColor, emissiveIntensity: 0,
              vertexColors: true, dithering: true,
            });
            obj.material = material;
            obj.castShadow = false;
            obj.receiveShadow = false;
            this.materials.push(material);
            this.meshes.push(obj);
          });
          releaseOriginal();
          this.scene.add(this.model);
          this.ready = true;
          this.syncStyle();
          map.triggerRepaint();
        }, (error) => {
          if(disposed||this.removed)return;
          this.loadError = String(error && error.message ? error.message : error);
          console.error('东方明珠 GLB 载入失败', error);
        });

        this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
        this.renderer.autoClear = false;
        if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        // 线性色调映射更接近 MapLibre 普通白模，避免 ACES 把东方明珠整体压成深灰。
        if (THREE.LinearToneMapping !== undefined) this.renderer.toneMapping = THREE.LinearToneMapping;
        this.renderer.toneMappingExposure = Math.max(0, Math.min(4, owner.state.pearlBrightness));
      },

      render(gl, args) {
        if (!this.ready || !this.model) return;
        const zoom = this.map.getZoom();
        const visible = (owner.state.viewMode === '3d' || zoom >= 15) && zoom >= 15;
        this.model.visible = visible;
        if (!visible) return;

        // 与普通建筑共用 v2.23 的缩放进度，并以地面轴心进行 XYZ 等比缩放。
        const growth = owner.buildingGrowthScale(zoom);
        const rotationX = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(1, 0, 0), transform.rotateX);
        const rotationY = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0, 1, 0), transform.rotateY);
        const rotationZ = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0, 0, 1), transform.rotateZ);
        const projection = args && args.defaultProjectionData ? args.defaultProjectionData.mainMatrix : args;
        const matrix = new THREE.Matrix4().fromArray(projection);
        const local = new THREE.Matrix4()
          .makeTranslation(transform.x, transform.y, transform.z)
          .scale(new THREE.Vector3(transform.scale * growth, -transform.scale * growth, transform.scale * growth))
          .multiply(rotationX).multiply(rotationY).multiply(rotationZ);
        this.camera.projectionMatrix = matrix.multiply(local);
        // Explicit R5 adapter hook; only this independent host copy is changed.
        this.map.fire('heatmodelrender', {scene:this.scene,sceneToMercator:local,renderer:this.renderer});
        this.renderer.resetState();
        this.renderer.render(this.scene, this.camera);
      },

      onRemove() {
        if(this.removed)return;
        this.map.fire('heatmodelremove');
        this.removed=true;this.ready=false;
        for (const material of this.materials) material.dispose();
        if (this.model) this.model.traverse((obj) => { if (obj.geometry) obj.geometry.dispose(); });
        if (this.renderer) this.renderer.dispose();
        this.materials=[];this.meshes=[];this.model=null;this.scene?.clear();
      },
    };

    this._orientalPearlLayer = layer;
    try { m.addLayer(layer, beforeId); } catch (e) { m.addLayer(layer); }
  }

  // 哈利克 v4.2：总平面仅决定前排建筑位置，混元生成最终一体化网格和内置贴图。
  // 地图只保留整体尺寸、旋转、位置与材质调节，避免再次拆分连续网格。
  addHalicConferenceModel(beforeId) {
    const m = this.map;
    const id = 'sh-halic-congress-model-v42';
    if (!m || m.getLayer(id)) return;
    if (!env.THREE || !env.GLTFLoader || !env.HALIC_CONGRESS_GLB_V42_BASE64) {
      this._halicLoadAttempts = (this._halicLoadAttempts || 0) + 1;
      if (this._halicLoadAttempts > 150) return;
      clearTimeout(this._halicLoadTimer);
      this._halicLoadTimer = setTimeout(() => this.addHalicConferenceModel(beforeId), 80);
      return;
    }
    this._halicLoadAttempts = 0;

    const THREE = env.THREE;
    const owner = this;
    // 基准来自 OSM way 250080215；等比缩放后将锚点向东南微调，保持临水入口位置稳定。
    const anchor = [28.940175, 41.0499023];
    const origin = maplibregl.MercatorCoordinate.fromLngLat(anchor, 0);
    const meterScale = origin.meterInMercatorCoordinateUnits();
    const uniformModelScale = meterScale * 0.95;
    const transform = {
      x: origin.x, y: origin.y, z: origin.z,
      // v2.76：XYZ 使用同一比例。禁止在旋转后的地图坐标中分别拉伸横纵轴，避免屋顶、拱门和塔楼变形。
      scale: uniformModelScale,
      meterScale,
      // 水平旋转由界面参数实时控制；0° 对应 v2.76 朝向，默认在该基准上追加 90°。
      rotateX: Math.PI / 2, baseRotationDeg: -28, rotateZ: 0,
    };
    const layer = {
      id, type: 'custom', renderingMode: '3d',
      model: null, ready: false, materials: new Set(),

      syncMaterials() {
        if (!this.materials.size) return;
        const setTextureDetail = (texture, repeatX, repeatY = repeatX) => {
          if (!texture) return;
          texture.wrapS = THREE.RepeatWrapping;
          texture.wrapT = THREE.RepeatWrapping;
          texture.repeat.set(repeatX, repeatY);
          if (this.renderer && this.renderer.capabilities) {
            texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
          }
          texture.needsUpdate = true;
        };
        for (const material of this.materials) {
          const color = owner.state.halicStoneColor;
          if (material.color) {
            if (!material.userData.halicBaseColor) material.userData.halicBaseColor = material.color.clone();
            material.color.copy(material.userData.halicBaseColor).multiply(new THREE.Color(color));
          }
          if (material.roughness !== undefined) {
            if (!Number.isFinite(material.userData.halicBaseRoughness)) material.userData.halicBaseRoughness = material.roughness;
            const roughnessRatio = Math.max(0.15, Math.min(1, owner.state.halicRoughness)) / 0.78;
            material.roughness = Math.max(0.08, Math.min(1, material.userData.halicBaseRoughness * roughnessRatio));
          }
          if (!material.userData.halicColorControlReady) {
            material.userData.halicColorControlReady = true;
            material.userData.halicColorUniforms = {
              brightness: { value: owner.state.halicTextureBrightness },
              saturation: { value: owner.state.halicTextureSaturation },
              contrast: { value: owner.state.halicTextureContrast },
            };
            material.onBeforeCompile = (shader) => {
              const uniforms = material.userData.halicColorUniforms;
              shader.uniforms.halicTextureBrightness = uniforms.brightness;
              shader.uniforms.halicTextureSaturation = uniforms.saturation;
              shader.uniforms.halicTextureContrast = uniforms.contrast;
              shader.fragmentShader = `uniform float halicTextureBrightness;\nuniform float halicTextureSaturation;\nuniform float halicTextureContrast;\n${shader.fragmentShader}`;
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <map_fragment>',
                `#include <map_fragment>\nfloat halicLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));\ndiffuseColor.rgb = mix(vec3(halicLuma), diffuseColor.rgb, halicTextureSaturation);\ndiffuseColor.rgb = (diffuseColor.rgb - vec3(0.5)) * halicTextureContrast + vec3(0.5);\ndiffuseColor.rgb = clamp(diffuseColor.rgb * halicTextureBrightness, 0.0, 1.0);`,
              );
            };
            material.customProgramCacheKey = () => 'halic-v42-hunyuan-color-controls';
            material.needsUpdate = true;
          }
          const uniforms = material.userData.halicColorUniforms;
          if (uniforms) {
            uniforms.brightness.value = Math.max(0.3, Math.min(2, owner.state.halicTextureBrightness));
            uniforms.saturation.value = Math.max(0, Math.min(2, owner.state.halicTextureSaturation));
            uniforms.contrast.value = Math.max(0.5, Math.min(1.8, owner.state.halicTextureContrast));
          }
          setTextureDetail(material.map, 1);
          setTextureDetail(material.normalMap, 1);
          if (material.normalMap && material.normalScale) material.normalScale.set(0.42, 0.42);
          material.dithering = true;
        }
        if (this.renderer) this.renderer.toneMappingExposure = owner.state.halicBrightness;
        if (this.map) this.map.triggerRepaint();
      },

      syncBuildingEdits() {
        this.syncMaterials();
        if (this.map) this.map.triggerRepaint();
      },

      syncLight() {
        const az = owner.state.azimuth * Math.PI / 180;
        const alt = owner.state.altitude * Math.PI / 180;
        const direction = new THREE.Vector3(
          Math.sin(az) * Math.cos(alt),
          -Math.cos(az) * Math.cos(alt),
          Math.max(0.16, Math.sin(alt)),
        ).normalize();
        if (this.keyLight) {
          this.keyLight.color.set(owner.state.lightColor);
          this.keyLight.intensity = 1.0 + owner.state.intensity * 1.45;
          this.keyLight.position.copy(direction).multiplyScalar(260);
          this.keyLight.target.position.set(0, 0, 10);
        }
        if (this.fillLight) {
          this.fillLight.color.set(owner.mix(owner.state.lightColor, '#9dc8df', 0.62));
          this.fillLight.intensity = 0.58 + owner.state.intensity * 0.38;
          this.fillLight.position.copy(direction).multiplyScalar(-180);
          this.fillLight.position.z = Math.max(36, Math.abs(this.fillLight.position.z) * 0.4);
        }
        if (this.renderer) this.renderer.toneMappingExposure = owner.state.halicBrightness;
      },

      onAdd(map, gl) {
        this.map = map;
        this.camera = new THREE.Camera();
        this.scene = new THREE.Scene();
        // 天空半球光保留玻璃、石材和金属的暗部层次，两个方向光建立真实受光/背光关系。
        this.hemisphereLight = new THREE.HemisphereLight(0xe8f3ff, 0xb9aa91, 1.32);
        this.keyLight = new THREE.DirectionalLight(0xfff2dc, 2.4);
        this.fillLight = new THREE.DirectionalLight(0xa7c9df, 0.48);
        this.keyLight.castShadow = true;
        this.keyLight.shadow.mapSize.set(1024, 1024);
        this.keyLight.shadow.camera.left = -180;
        this.keyLight.shadow.camera.right = 180;
        this.keyLight.shadow.camera.top = 220;
        this.keyLight.shadow.camera.bottom = -220;
        this.keyLight.shadow.camera.near = 1;
        this.keyLight.shadow.camera.far = 700;
        this.keyLight.shadow.bias = -0.00035;
        this.keyLight.shadow.normalBias = 0.035;
        this.scene.add(this.hemisphereLight, this.keyLight, this.keyLight.target, this.fillLight);

        const raw = atob(env.HALIC_CONGRESS_GLB_V42_BASE64);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        new env.GLTFLoader().parse(bytes.buffer, '', (gltf) => {
          this.model = gltf.scene;
          this.model.name = '土耳其哈利克会议中心_混元一体化网格_v4.2_临水前排';
          const bounds = new THREE.Box3().setFromObject(this.model);
          if (Number.isFinite(bounds.min.y)) this.model.position.y -= bounds.min.y;
          const clonedMaterials = new Map();
          this.model.traverse((obj) => {
            if (!obj.isMesh) return;
            if (obj.geometry) {
              if (!obj.geometry.getAttribute('normal')) obj.geometry.computeVertexNormals();
              obj.geometry.normalizeNormals();
            }
            const sourceList = Array.isArray(obj.material) ? obj.material : [obj.material];
            const list = sourceList.map((source) => {
              if (!source) return source;
              if (!clonedMaterials.has(source.uuid)) clonedMaterials.set(source.uuid, source.clone());
              return clonedMaterials.get(source.uuid);
            });
            obj.material = Array.isArray(obj.material) ? list : list[0];
            for (const material of list) {
              if (!material) continue;
              material.dithering = true;
              material.needsUpdate = true;
              this.materials.add(material);
            }
            obj.castShadow = true;
            obj.receiveShadow = true;
          });
          this.scene.add(this.model);
          this.ready = true;
          this.syncBuildingEdits();
          this.syncLight();
          map.triggerRepaint();
        }, (error) => {
          this.loadError = String(error && error.message ? error.message : error);
          console.error('哈利克会议中心 GLB 载入失败', error);
        });

        this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
        this.renderer.autoClear = false;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        if (THREE.ACESFilmicToneMapping !== undefined) this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = owner.state.halicBrightness;
      },

      render(gl, args) {
        if (!this.ready || !this.model) return;
        const zoom = this.map.getZoom();
        const center = this.map.getCenter();
        const metersPerLon = 111320 * Math.cos(center.lat * Math.PI / 180);
        const dx = (center.lng - anchor[0]) * metersPerLon;
        const dy = (center.lat - anchor[1]) * 111320;
        // 仅在会场周边渲染；在上海视图中不产生额外 GPU 负担。
        const visible = zoom >= 15 && (dx * dx + dy * dy) < 36000000;
        this.model.visible = visible;
        if (!visible) return;

        const growth = owner.ordinaryBuildingGrowthScale(zoom);
        const modelScale = Math.max(0.4, Math.min(1, owner.state.halicModelScale));
        const displayScale = growth * modelScale;
        const rotationX = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(1, 0, 0), transform.rotateX);
        const rotationOffsetDeg = Math.max(-180, Math.min(180, Number(owner.state.halicRotation) || 0));
        const rotationDeg = transform.baseRotationDeg + rotationOffsetDeg;
        const rotationY = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0, 1, 0), rotationDeg * Math.PI / 180);
        const rotationZ = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0, 0, 1), transform.rotateZ);
        const eastMeters = Math.max(-150, Math.min(150, Number(owner.state.halicOffsetEast) || 0));
        const northMeters = Math.max(-150, Math.min(150, Number(owner.state.halicOffsetNorth) || 0));
        const heightMeters = Math.max(-30, Math.min(60, Number(owner.state.halicOffsetHeight) || 0));
        // Mercator X 向东、Y 向南、Z 向上；因此北向偏移需要在 Y 轴取负。
        const translatedX = transform.x + eastMeters * transform.meterScale;
        const translatedY = transform.y - northMeters * transform.meterScale;
        const translatedZ = transform.z + heightMeters * transform.meterScale;
        const projection = args && args.defaultProjectionData ? args.defaultProjectionData.mainMatrix : args;
        const matrix = new THREE.Matrix4().fromArray(projection);
        const renderScale = transform.scale * displayScale;
        const local = new THREE.Matrix4()
          .makeTranslation(translatedX, translatedY, translatedZ)
          .scale(new THREE.Vector3(renderScale, -renderScale, renderScale))
          .multiply(rotationX).multiply(rotationY).multiply(rotationZ);
        this.camera.projectionMatrix = matrix.multiply(local);
        this.syncLight();
        this.renderer.resetState();
        this.renderer.render(this.scene, this.camera);
      },

      onRemove() {
        for (const material of this.materials) material.dispose();
        if (this.model) this.model.traverse((obj) => { if (obj.geometry) obj.geometry.dispose(); });
        if (this.renderer) this.renderer.dispose();
      },
    };

    this._halicConferenceLayer = layer;
    try { m.addLayer(layer, beforeId); } catch (e) { m.addLayer(layer); }
  }

  // 找到所有地面填充与道路线之后、首个地图文字之前的位置。
  // Liberty 样式的 symbol 与道路层并非绝对分组，不能再用“第一个 symbol”作为 3D 图层锚点。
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
  }

  // 明确固定渲染顺序：地面/道路 → 行政线 → 投影 → 建筑 → 地标 → 文字。
  // 道路因此仍保留原样式和文字，但道路几何会被建筑正确遮挡，不再穿到屋顶或立面。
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
  }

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
    const ordinaryBuildingFilter = ['all',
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
      this._shadowCanvas.id = config.canvasId;
      this._shadowCanvas.width = 1024;
      this._shadowCanvas.height = 1024;
      // CanvasSource 在部分浏览器中通过元素 ID 获取画布；放到视口外可避免离屏元素解析失败。
      Object.assign(this._shadowCanvas.style, {
        position: 'fixed', left: '-12000px', top: '-12000px', width: '1024px', height: '1024px',
        pointerEvents: 'none', opacity: '0', zIndex: '-1',
      });
      config.container.appendChild(this._shadowCanvas);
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
    if (!m.getSource('sh-rounded-main')) m.addSource('sh-rounded-main', { type: 'geojson', generateId:true, tolerance:0, buffer:128, data: empty });
    if (!m.getSource('sh-halic-ordinary-buildings')) {
      const halicOrdinary = env.HALIC_ORDINARY_BUILDINGS_V1 || empty;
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
      setTimeout(() => this.suppressHalicBaseGeometry(), delay));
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
      setTimeout(() => this.refreshRoundedBuildings(), delay));
    // 投影不再等待圆角建筑计算完成；Z15 起直接从当前瓦片读取建筑并补做多次加载重试。
    for (const timer of (this._initialShadowTimers || [])) clearTimeout(timer);
    this._initialShadowTimers = [120, 420, 900, 1800].map(delay =>
      setTimeout(() => this.refreshBuildingShadows(), delay));
    m.once('idle', () => this.refreshRoundedBuildings());
  }

  suppressHalicBaseGeometry() {
    const m = this.map;
    const layerId = 'sh-buildings-3d';
    if (!m || !m.getLayer(layerId) || !this._ordinaryBuildingBaseFilter) return;
    if (this._halicHiddenIdsKey === 'white-simple-model') return;
    this._halicHiddenIdsKey = 'white-simple-model';
    try { m.setFilter(layerId, this._ordinaryBuildingBaseFilter); } catch (e) {}
  }

  async roundedSourceSignature(raw,stale=()=>false) {
    const keys=new Set();let start=performance.now();
    for(const f of raw){const p=f.properties||{};keys.add(`${f.id}:${JSON.stringify(f.geometry)}:${p.render_height??p.height??6}`);
      if(performance.now()-start>=4){await new Promise(r=>globalThis.setTimeout(r,0));if(stale())return null;start=performance.now();}}
    return stale()?null:[...keys].sort().join('|');
  }

  async refreshRoundedBuildings(attempt = 0) {
    this._roundedStage={phase:"refresh",attempt};
    clearTimeout(this._roundSourceTimer);
    clearTimeout(this._roundRefreshTimer);
    const m = this.map;
    this._cancelRounded?.();
    this._roundToken = (this._roundToken || 0) + 1;
    if (!m || !env.turf) return;
    // Unrelated shadow/landmark sources may still load after vector tiles settle.
    // Only the style and building vector source are prerequisites for this job.
    if (!m.getStyle()?.layers || !m.getSource(this.vecSource()) || !m.isSourceLoaded(this.vecSource())) {
      this._roundedStage={phase:"wait-vector",attempt};
      if(attempt<25)this._roundRefreshTimer=setTimeout(()=>this.refreshRoundedBuildings(attempt+1),100);
      return;
    }
    if (m.getZoom() < 15) {
      this._roundToken = (this._roundToken || 0) + 1;
      const hadBuildings = this._roundedReady || this._roundedBuildingFeatures?.length;
      this._roundedReady = false;
      this._roundedBuildingFeatures = [];
      this._roundedBuildingVersion = (this._roundedBuildingVersion || 0) + 1;
      this.scheduleBuildingShadows();
      this.applyBuildingMaterial();
      if(hadBuildings)publishBuildings(this._roundedBuildingVersion);
      return;
    }
    const src = this.vecSource();
    if (!src || !m.getSource('sh-rounded-main')) return;
    let raw;
    try { raw = m.querySourceFeatures(src, { sourceLayer: 'building' }); } catch (e) { return; }
    const token = this._roundToken;
    const signature=await this.roundedSourceSignature(raw,()=>disposed||this.map!==m||token!==this._roundToken);
    if(signature===null)return;
    this._roundedSourceSignature=signature;
    const main = [], seen = new Set(), originalByKey = new Map();
    const cache = this._roundedCache || (this._roundedCache = new Map());
    if (cache.size > 5000) {cache.clear();this._roundedIds?.clear();}
    const viewCenter = m.getCenter();
    const viewBearing = m.getBearing() * Math.PI / 180;
    const viewEast = Math.sin(viewBearing);
    const viewNorth = Math.cos(viewBearing);
    const metersPerDegreeLon = 111320 * Math.cos(viewCenter.lat * Math.PI / 180);
    let index = 0;
    const schedule = env.requestIdleCallback
      ? (fn) => env.requestIdleCallback(fn, { timeout: 120 })
      : (fn) => env.setTimeout(() => fn({ timeRemaining: () => 8 }), 0);
    const work = async (deadline) => {
      this._roundedStage={phase:"work",token,current:this._roundToken,index};
      if (token !== this._roundToken || !this.map?.getStyle()?.layers) return;
      let processed = 0;const sliceStart=performance.now();
      while (index < raw.length && main.length < 800 && (processed===0 || performance.now()-sliceStart<4)) {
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
        originalByKey.set(key,gj);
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
          main.push({ ...cached, properties: { ...cached.properties, ...p, height, depthTone, __roundKey:key } });
          continue;
        }
        try {
          // 只生成单层圆角主体，不叠加屋顶层。倒角半径由 1.8m 提高到 3.4m，
          // 正负缓冲仍保持 0.6m 的净差值，因此转角更圆润但建筑占地不会明显膨胀。
          const expanded = turf.buffer(gj, 3.4, { units: 'meters', steps: 4 });
          const rounded = turf.buffer(expanded, -2.8, { units: 'meters', steps: 4 }) || gj;
          const output = { ...rounded, properties: { ...p, height, depthTone, __roundKey:key } };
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
      // Never overwrite the visible GeoJSON source: worker updates can discard its
      // currently drawn tiles. Upload into a separate, bounded standby source.
      if (!main.length) {this._roundedStage={phase:"empty",raw:raw.length};return;}
      const nextId = this._roundedActive === 'sh-rounded-buildings-3d'
        ? 'sh-rounded-buildings-3d-next' : 'sh-rounded-buildings-3d';
      const sourceId = nextId === 'sh-rounded-buildings-3d' ? 'sh-rounded-main' : 'sh-rounded-next';
      if (!m.getSource(sourceId)) m.addSource(sourceId, {type:'geojson', generateId:true, tolerance:0, buffer:128, data:{type:'FeatureCollection',features:[]}});
      if (!m.getLayer(nextId)) {
        const base = m.getStyle().layers.find(l => l.id === 'sh-rounded-buildings-3d');
        m.addLayer({...base,id:nextId,source:sourceId,layout:{...base.layout,visibility:'none'}}, 'sh-rounded-buildings-3d');
      }
      const nextSource=m.getSource(sourceId);
      const ids=this._roundedIds||(this._roundedIds=new Map());
      for(const f of main){const key=f.properties.__roundKey;if(!ids.has(key))ids.set(key,this._roundedId=(this._roundedId||0)+1);f.id=ids.get(key);}
      const retainedId=nextId+'-retained';
      if(!m.getLayer(retainedId)){
        const base=m.getStyle().layers.find(l=>l.id==='sh-buildings-3d');
        m.addLayer({...base,id:retainedId,layout:{...base.layout,visibility:'none'},paint:{...base.paint,'fill-extrusion-opacity':0}},nextId);
      }
      m.setFilter(nextId,null);
      m.setFilter(retainedId,['==',['id'],-1]);
      let retainedKeys=new Set(), retainedIds=[];
      this._roundedStage={phase:"upload",token};
      this._roundedUpload = true;
      let finished=false, timer, geometryRetried=false;
      const camera=()=>JSON.stringify([m.getCenter(),m.getZoom(),m.getBearing(),m.getPitch()]);
      const revision=camera();
      const keyOf=f=>f.properties?.__roundKey;
      const expected=new Set();
      const rawKey=f=>{
        if(f.properties?.__roundKey)return f.properties.__roundKey;
        const p=f.properties||{},height=Math.max(3,+(p.render_height??p.height??6)||6);
        return `${f.id??p.osm_id??p.id??''}:${turf.bbox(f.toJSON?f.toJSON():f).map(v=>v.toFixed(5)).join(',')}:${height}`;
      };
      const stale=()=>disposed||token!==this._roundToken||this.map!==m||camera()!==revision;
      const query=ids=>queryBuildings(m,ids,stale);
      if(this._roundedReady && this._roundedActive) for(const f of (await query([this._roundedActive,this._roundedActive+'-retained'].filter(id=>m.getLayer(id))))??[]) {
        expected.add(rawKey(f));
      }
      // Compare actual visible vector footprints, not bounding rectangles: a
      // long multipart polygon can have a box inside the view but no visible part.
      const collectVectorExpected=async()=>{const features=await query(['sh-buildings-3d']);if(!features)return false;let sliceStart=performance.now();for(const f of features) {
        if(performance.now()-sliceStart>=4){await new Promise(resolve=>setTimeout(resolve,0));if(stale())return false;sliceStart=performance.now();}
        const gj=f.toJSON?f.toJSON():f;
        if(this.isOrientalPearlFeature(f,gj)||this.isHalicSitePartFeature(f,gj))continue;
        const p=f.properties||{},height=Math.max(3,+(p.render_height??p.height??6)||6);
        const box=turf.bbox(gj).map(v=>v.toFixed(5)).join(',');
        expected.add(`${f.id??p.osm_id??p.id??''}:${box}:${height}`);
      }return true;};
      if(!this._roundedReady && !await collectVectorExpected())return;
      if(stale())return;
      const cancel = () => {
        if(finished)return; finished=true;
        this._roundedStage={phase:"cancel",token};
        clearTimeout(timer);
        m.off('render',commit);m.off('movestart',cancel);
        if(this._cancelRounded===cancel){this._cancelRounded=null;this._roundedUpload=false;this._roundedCandidate=null;}
        if(!disposed && this.map===m)this.applyBuildingMaterial();
      };
      this._cancelRounded=cancel;
      let querying=false;
      const commit = async () => {
        if(querying)return;querying=true;
        try {
        if (finished)return;
        if (disposed || token !== this._roundToken || this.map !== m || camera()!==revision || m.getZoom()<15 || this.isHalicView(m.getCenter())) {cancel();return;}
        if(!m.isSourceLoaded(sourceId))return;
        // A source-loaded event can precede the first rendered vector frame.
        // Bind the first nonempty visible set to this same camera revision.
        if(!expected.size && !this._roundedReady && !await collectVectorExpected())return;
        const candidates=await query([nextId]);if(!candidates||finished)return;
        const available=new Set(candidates.map(keyOf).filter(Boolean));
        // Source readiness and the old visible layer cannot prove that the new
        // filtered layer has a drawable bucket. Require the candidate itself.
        const retained=retainedKeys.size?await query([retainedId]):[];if(!retained||finished||stale())return;
        for(const f of retained)if(retainedKeys.has(rawKey(f)))available.add(rawKey(f));
        this._roundedCheck={expected:expected.size,available:available.size,missing:[...expected].filter(key=>!available.has(key))};
        if(available.size && this._roundedCheck.missing.length && !geometryRetried){
          // Preserve visibility only when the generated key really exists in loaded
          // source tiles. A missing payload is NOT accepted as a visibility mismatch.
          const loaded=new Set(m.querySourceFeatures(sourceId).map(keyOf));
          const missing=this._roundedCheck.missing;
          if(missing.some(key=>!loaded.has(key) || !originalByKey.has(key)))return;
          const originals=missing.map(key=>originalByKey.get(key));
          if(originals.some(f=>f.id===undefined))return;
          geometryRetried=true;
          // A vector id may span several tile fragments: retain every fragment of
          // that id and exclude them all from rounded rendering to avoid overlap.
          retainedIds=[...new Set(originals.map(f=>f.id))];
          retainedKeys=new Set([...originalByKey].filter(([,f])=>retainedIds.includes(f.id)).map(([key])=>key));
          m.setFilter(nextId,['!', ['in',['get','__roundKey'],['literal',[...retainedKeys]]]]);
          m.setFilter(retainedId,['all',this._ordinaryBuildingBaseFilter,['in',['id'],['literal',retainedIds]]]);
          this._roundedRetained=missing;
          this.applyBuildingMaterial();
          return;
        }
        if(!expected.size || this._roundedCheck.missing.length || !m.isSourceLoaded(this.vecSource()))return;
        cancel();
        this._roundedActive=nextId;
        this._roundedBuildingFeatures=main;
        this._roundedBuildingVersion=(this._roundedBuildingVersion||0)+1;
        this._roundedReady=true;
        this.scheduleBuildingShadows();this.applyBuildingMaterial();
        publishBuildings(this._roundedBuildingVersion);
        }catch(error){cancel();}
        finally{querying=false;if(!finished)setTimeout(()=>{if(!finished)m.triggerRepaint();},32);}
      };
      m.on('movestart',cancel);
      timer=setTimeout(cancel,10000);
      uploads.set(nextSource,{type:'FeatureCollection',features:main},stale).then(ok=>{
        if(!ok){cancel();return;}
        if(finished || disposed || token!==this._roundToken || this.map!==m)return;
        this._roundedCandidate=nextId;
        this.applyBuildingMaterial();
        m.on('render',commit);m.triggerRepaint();
      }).catch(cancel);
    };
    schedule(work);
  }

  addDistrictBoundaries() {
    const m = this.map;
    if (m.getLayer('sh-districts')) { this.enforce3DLayerOrder(); return; }
    const src = this.vecSource();
    if (!src) return;
    try {
      const layer = {
        id: 'sh-districts', type: 'line', source: src, 'source-layer': 'boundary',
        filter: ['all', ['>=', ['to-number', ['get', 'admin_level']], 4], ['<=', ['to-number', ['get', 'admin_level']], 8]],
        paint: { 'line-color': '#9285ad', 'line-opacity': 0.6, 'line-dasharray': [2.5, 1.5],
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 10, 1.1, 14, 2] },
      };
      const beforeId = ['sh-shadow-raster', 'sh-shadow', 'sh-shadow-edge', 'sh-buildings-3d']
        .find(id => m.getLayer(id)) || this.baseMapLabelAnchor();
      try { m.addLayer(layer, beforeId); } catch (e) { m.addLayer(layer); }
      this.enforce3DLayerOrder();
    } catch (e) {}
  }

  // 世界视角只保留纯净地面、水域、行政边界和文字；城市层级再显示公园、
  // landcover、landuse 与地形晕渲，避免跨洲转场缩到全球时出现瓦片状叠加纹理。
  isWorldGroundTextureLayer(layer) {
    const id = String(layer && layer.id || '').toLowerCase();
    const sl = String(layer && layer['source-layer'] || '').toLowerCase();
    const type = layer && layer.type;
    // OpenFreeMap 在低缩放级别还会使用 Natural Earth 等 raster 地貌底纹。
    // 自定义投影同样是 raster，必须明确排除，避免影响 Z15 以上建筑投影。
    if (type === 'raster') return id !== 'sh-shadow-raster' && !id.startsWith('sh-shadow');
    if (type !== 'fill' && type !== 'hillshade') return false;
    if (sl === 'water' || sl === 'waterway' || /water|ocean|sea|river|canal/.test(id)) return false;
    return sl === 'landcover' || sl === 'landuse'
      || /landcover|landuse|residential|industrial|commercial|hillshade|terrain|relief/.test(id)
      || /park|wood|forest|scrub|orchard|grass|meadow|cemetery|golf|garden|pitch|playground|recreation/.test(id);
  }

  limitWorldGroundTexture(layer) {
    const m = this.map;
    if (!m || !layer || !this.isWorldGroundTextureLayer(layer)) return;
    if (!this._worldGroundZoomRanges) this._worldGroundZoomRanges = {};
    if (!this._worldGroundZoomRanges[layer.id]) {
      this._worldGroundZoomRanges[layer.id] = {
        min: Number.isFinite(layer.minzoom) ? layer.minzoom : 0,
        max: Number.isFinite(layer.maxzoom) ? layer.maxzoom : 24,
      };
    }
    const range = this._worldGroundZoomRanges[layer.id];
    // Z8 以下（含 Z7）保持纯净世界底图；Z8 起才恢复城市地表细节。
    const cityMinZoom = 8;
    try {
      if (range.max <= cityMinZoom) {
        m.setLayoutProperty(layer.id, 'visibility', 'none');
      } else if (typeof m.setLayerZoomRange === 'function') {
        m.setLayerZoomRange(layer.id, Math.max(range.min, cityMinZoom), range.max);
      }
    } catch (e) {}
  }

  rememberBaseFillPaint(layer) {
    if (!layer || layer.type !== 'fill') return null;
    if (!this._baseFillPaint) this._baseFillPaint = {};
    if (!this._baseFillPaint[layer.id]) {
      const paint = layer.paint || {};
      const original = {};
      for (const property of ['fill-color', 'fill-outline-color', 'fill-pattern']) {
        original[property] = {
          exists: Object.prototype.hasOwnProperty.call(paint, property),
          value: this.map.getPaintProperty(layer.id, property),
        };
      }
      this._baseFillPaint[layer.id] = original;
    }
    return this._baseFillPaint[layer.id];
  }

  restoreBaseFillPaint(id, original, properties) {
    if (!original) return;
    for (const property of properties) {
      const saved = original[property];
      if (!saved) continue;
      try { this.map.setPaintProperty(id, property, saved.exists ? saved.value : null); } catch (e) {}
    }
  }

  rememberBaseLineColor(layer) {
    if (!layer || layer.type !== 'line') return null;
    if (!this._baseLineColors) this._baseLineColors = {};
    if (!(layer.id in this._baseLineColors)) {
      this._baseLineColors[layer.id] = this.map.getPaintProperty(layer.id, 'line-color');
    }
    return this._baseLineColors[layer.id];
  }

  setSemanticFill(id, color, outlineColor = color) {
    this.map.setPaintProperty(id, 'fill-color', color);
    if (this.state.themeMode !== 'dark') return;
    // Liberty 的道路面与湿地等图层可能仍引用浅色 sprite；深色模式统一改成纯色面。
    try { this.map.setPaintProperty(id, 'fill-pattern', null); } catch (e) {}
    try { this.map.setPaintProperty(id, 'fill-outline-color', outlineColor); } catch (e) {}
  }

  applyColors() {
    const m = this.map;
    if (!m) return;
    const { ground, road, water } = this.state;
    const isDarkTheme = this.state.themeMode === 'dark';
    const roadColor = this.roadTransitionColor(road);
    const roadOutlineColor = this.roadTransitionColor(this.state.roadOutline);
    for (const L of (m.getStyle().layers || [])) {
      const id = L.id, sl = L['source-layer'] || '', type = L.type;
      try {
        this.limitWorldGroundTexture(L);
        const originalFill = type === 'fill' ? this.rememberBaseFillPaint(L) : null;
        if (type === 'fill' && !isDarkTheme) {
          this.restoreBaseFillPaint(id, originalFill, ['fill-pattern', 'fill-outline-color']);
        }
        if (type === 'background') {
          m.setPaintProperty(id, 'background-color', ground);
          try { m.setPaintProperty(id, 'background-pattern', null); } catch (e) {}
          continue;
        }
        if (id === 'sh-buildings-3d' || id === 'sh-halic-ordinary-buildings-3d') {
          m.setPaintProperty(id, 'fill-extrusion-color', this.rawBuildingDepthColorExpression());
          m.setPaintProperty(id, 'fill-extrusion-opacity', 1);
          m.setPaintProperty(id, 'fill-extrusion-vertical-gradient', this.state.buildingGradient > 0.01);
          continue;
        }
        if (id.startsWith('sh-shadow') || id === 'sh-districts') continue;

        const waterway = sl === 'waterway' || id.includes('waterway') || id.includes('river') || id.includes('canal');
        const waterish = sl === 'water' || id.includes('water') || id.includes('ocean') || id.includes('sea');
        if (waterway && type === 'line') { m.setPaintProperty(id, 'line-color', water); continue; }
        if (waterish && type === 'fill') { this.setSemanticFill(id, water); continue; }

        const isTransportation = sl === 'transportation' || id.includes('road') || id.includes('highway')
          || id.includes('bridge') || id.includes('tunnel') || id.includes('street');
        const isAeroway = sl === 'aeroway' || id.includes('aeroway') || id.includes('airport')
          || id.includes('runway') || id.includes('taxiway') || id.includes('apron');
        if (isTransportation || (isDarkTheme && isAeroway)) {
          if (type === 'line') {
            if (isAeroway && !isTransportation) this.rememberBaseLineColor(L);
            const isOutline = id.includes('casing') || id.includes('outline');
            if (isOutline) {
              m.setPaintProperty(id, 'line-color', roadOutlineColor);
              if (!this._origRoadOutlineWidth) this._origRoadOutlineWidth = {};
              if (!(id in this._origRoadOutlineWidth)) {
                const lw = m.getPaintProperty(id, 'line-width');
                this._origRoadOutlineWidth[id] = (lw === undefined || lw === null) ? 1 : lw;
              }
              m.setPaintProperty(id, 'line-width', this.scaleSize(this._origRoadOutlineWidth[id], this.state.roadOutlineWidth));
            } else m.setPaintProperty(id, 'line-color', roadColor);
            continue;
          }
          if (type === 'fill') {
            this.setSemanticFill(id, roadColor, roadOutlineColor);
            if (isAeroway && !isTransportation) {
              if (!this._darkSpecialFills) this._darkSpecialFills = new Set();
              this._darkSpecialFills.add(id);
            }
            continue;
          }
        }
        if (!isDarkTheme && isAeroway) {
          if (type === 'line' && this._baseLineColors && id in this._baseLineColors) {
            m.setPaintProperty(id, 'line-color', this._baseLineColors[id]);
          } else if (type === 'fill' && this._darkSpecialFills && this._darkSpecialFills.has(id)) {
            this.restoreBaseFillPaint(id, originalFill, ['fill-color', 'fill-outline-color', 'fill-pattern']);
          }
          continue;
        }

        const isPark = sl === 'park' || id.includes('park');
        const isWood = id.includes('wood') || id.includes('forest') || id.includes('scrub') || id.includes('orchard');
        const isGrass = id.includes('grass') || id.includes('meadow');
        const isOtherGreen = id.includes('cemetery') || id.includes('golf') || id.includes('garden')
          || id.includes('pitch') || id.includes('playground') || id.includes('recreation');
        const isGreen = isPark || isWood || isGrass || isOtherGreen;
        if (isGreen && type === 'fill') {
          const opacity = isPark ? this.state.greenParkOpacity
            : isWood ? this.state.greenWoodOpacity
            : isGrass ? this.state.greenGrassOpacity
            : this.state.greenOtherOpacity;
          this.setSemanticFill(id, this.state.green);
          m.setPaintProperty(id, 'fill-opacity', Math.max(0, Math.min(1, opacity)));
          continue;
        }
        const isLanduse = sl === 'landcover' || sl === 'landuse' || id.includes('landcover') || id.includes('landuse') || id.includes('residential') || id.includes('industrial') || id.includes('commercial');
        if (isLanduse && type === 'fill') { this.setSemanticFill(id, ground); continue; }
        // 深色模式兜底：任何仍依赖浅色 sprite 的面都转为地面纯色，杜绝白色纹理残留。
        if (type === 'fill' && isDarkTheme && originalFill && originalFill['fill-pattern'].exists) {
          this.setSemanticFill(id, ground);
          if (!this._darkSpecialFills) this._darkSpecialFills = new Set();
          this._darkSpecialFills.add(id);
          continue;
        }
        if (type === 'fill' && !isDarkTheme && this._darkSpecialFills && this._darkSpecialFills.has(id)) {
          this.restoreBaseFillPaint(id, originalFill, ['fill-color', 'fill-outline-color', 'fill-pattern']);
        }
      } catch (e) {}
    }
    this.applyBuildingMaterial();
  }

  // 统一建筑材质：只保留自定义白模层，避免底图建筑层以灰色混入。
  applyBuildingMaterial() {
    const m = this.map;
    if (!m) return;
    const showBuildings = this.state.viewMode === '3d' || m.getZoom() >= 15;
    // 恢复 v2.15：圆角几何准备完成后立即启用，不再要求地图先回到俯视角。
    // v2.94：哈利克近景必须使用完整矢量建筑层。局部圆角 GeoJSON 只包含已加载瓦片的一部分，
    // 若在跨洲定位后强制接管，会把会场后方尚未进入圆角缓存的普通建筑整片隐藏。
    const inHalicView = this.isHalicView(m.getCenter());
    const inHalicRegion = this.isHalicRegionView(m.getCenter());
    const useRoundedBuildings = !!this._roundedReady && !inHalicView;
    if (this._orientalPearlLayer && this._orientalPearlLayer.syncStyle) this._orientalPearlLayer.syncStyle();
    if (this._halicConferenceLayer) {
      if (this._halicConferenceLayer.syncMaterials) this._halicConferenceLayer.syncMaterials();
      if (this._halicConferenceLayer.syncLight) this._halicConferenceLayer.syncLight();
    }
    for (const L of (m.getStyle().layers || [])) {
      const id = L.id, sl = L['source-layer'] || '';
      if (id.startsWith('sh-shadow')) continue;
      const isBuilding = sl === 'building' || /(^|[-_])building(s)?($|[-_])/i.test(id);
      if (!isBuilding) continue;
      if(id === 'sh-rounded-buildings-3d-retained' || id === 'sh-rounded-buildings-3d-next-retained'){
        const active=useRoundedBuildings && id===this._roundedActive+'-retained';
        const candidate=id===this._roundedCandidate+'-retained';
        m.setLayoutProperty(id,'visibility',showBuildings && !inHalicView && (active||candidate)?'visible':'none');
        m.setPaintProperty(id,'fill-extrusion-opacity-transition',{duration:0,delay:0});
        m.setPaintProperty(id,'fill-extrusion-opacity',active?1:0);
        m.setPaintProperty(id,'fill-extrusion-color',this.rawBuildingDepthColorExpression());
        continue;
      }
      if (id === 'sh-rounded-buildings-3d' || id === 'sh-rounded-buildings-3d-next') {
        try { m.setLayoutProperty(id, 'visibility', showBuildings && !inHalicView && ((useRoundedBuildings && id === this._roundedActive) || id === this._roundedCandidate) ? 'visible' : 'none'); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-color', this.buildingDepthColorExpression()); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-opacity-transition', {duration:0,delay:0}); m.setPaintProperty(id, 'fill-extrusion-opacity', id===this._roundedActive && useRoundedBuildings ? 1 : 0); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-vertical-gradient', this.state.buildingGradient > 0.01); } catch (e) {}
        continue;
      }
      if (id === 'sh-building-soft-edge') {
        try { m.setLayoutProperty(id, 'visibility', 'none'); } catch (e) {}
        try { m.setPaintProperty(id, 'line-opacity', 0); } catch (e) {}
        continue;
      }
      if (id === 'sh-building-turn-shadow') {
        try { m.setLayoutProperty(id, 'visibility', 'none'); } catch (e) {}
        try { m.setPaintProperty(id, 'line-opacity', 0); } catch (e) {}
        continue;
      }
      if (id === 'sh-buildings-3d') {
        // 会场近景显示完整普通建筑白模；动态过滤器只隐藏会场自身，避免彩色地标与底图重复。
        // Keep vector buckets warm so moving away from a rounded snapshot never
        // exposes a frame waiting for a formerly hidden vector layer to rebuild.
        try { m.setLayoutProperty(id, 'visibility', showBuildings ? 'visible' : 'none'); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-color', this.rawBuildingDepthColorExpression()); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-opacity-transition', {duration:0,delay:0}); m.setPaintProperty(id, 'fill-extrusion-opacity', useRoundedBuildings ? 0 : 1); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-vertical-gradient', this.state.buildingGradient > 0.01); } catch (e) {}
        continue;
      }
      if (id === 'sh-halic-ordinary-buildings-3d') {
        // 补充层只在哈利克周边启用；材质、纵向渐变和生长时间与普通建筑完全一致。
        try { m.setLayoutProperty(id, 'visibility', showBuildings && inHalicRegion ? 'visible' : 'none'); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-color', this.rawBuildingDepthColorExpression()); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-opacity', 1); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-vertical-gradient', this.state.buildingGradient > 0.01); } catch (e) {}
        continue;
      }
      try { m.setLayoutProperty(id, 'visibility', 'none'); } catch (e) {}
      try {
        if (L.type === 'fill-extrusion') m.setPaintProperty(id, 'fill-extrusion-opacity', 0);
        if (L.type === 'fill') m.setPaintProperty(id, 'fill-opacity', 0);
        if (L.type === 'line') m.setPaintProperty(id, 'line-opacity', 0);
      } catch (e) {}
    }
  }

  applyLight() {
    const m = this.map;
    if (!m) return;
    try {
      // MapLibre 的 light intensity 同时控制方向光反差；限制上限并增加基础补光，避免背光面过暗。
      const glow = Math.max(0, Math.min(1, this.state.buildingGlow));
      const gradient = Math.max(0, Math.min(1, this.state.buildingGradient));
      const shadeStrength = Math.max(0, Math.min(1, this.state.buildingShadeStrength));
      const topLight = Math.max(0, Math.min(1, this.state.buildingTopLight));
      const bottomLight = Math.max(0, Math.min(1, this.state.buildingBottomLight));
      const fillLight = Math.max(0, Math.min(1, this.state.buildingFillLight));
      // MapLibre 的 light intensity 越高，受光面与背光面的差异越大。
      // 因此暗面强度为 0% 时必须把方向光反差降到接近 0，而不是保留旧版约三成的灰度。
      const shadeResponse = Math.pow(shadeStrength, 0.72);
      const effectiveTopLight = 1 - (1 - topLight) * shadeResponse;
      const topLightColor = this.adjust(this.state.lightColor, -(1 - effectiveTopLight) * 0.42);
      const maxContrast = Math.min(0.88,
        (0.38 + Math.pow(this.state.intensity, 0.82) * 0.36
          + gradient * (0.1 + shadeStrength * 0.06))
        * (1 - bottomLight * (0.05 + gradient * 0.04))
        * (1 - glow * 0.12));
      const fillRelief = 1 - fillLight * (0.08 + shadeStrength * 0.08);
      // 只给纵向渐变留下极弱残差，0% 时侧面接近白色但仍能辨认接地关系。
      const verticalResidual = gradient * (1 - bottomLight) * 0.012;
      const whiteModelIntensity = Math.min(0.88,
        verticalResidual + shadeResponse * maxContrast * fillRelief);
      m.setLight({ anchor: 'map', color: topLightColor, intensity: whiteModelIntensity,
        position: [1.2, this.state.azimuth, Math.max(0, 90 - this.state.altitude)] });
    } catch (e) {}
    if (this._orientalPearlLayer && this._orientalPearlLayer.syncStyle) this._orientalPearlLayer.syncStyle();
    if (this._halicConferenceLayer && this._halicConferenceLayer.syncLight) this._halicConferenceLayer.syncLight();
  }

  applyPearlStyle() {
    if (this._orientalPearlLayer && this._orientalPearlLayer.syncStyle) this._orientalPearlLayer.syncStyle();
  }

  halicBuildingEdit(buildingId = this.state.halicSelectedBuilding) {
    const saved = (this.state.halicBuildingEdits || {})[buildingId] || {};
    return {
      visible: saved.visible !== false,
      brightness: Number.isFinite(+saved.brightness) ? +saved.brightness : 1,
      scale: Number.isFinite(+saved.scale) ? +saved.scale : 1,
      rotation: Number.isFinite(+saved.rotation) ? +saved.rotation : 0,
      offsetDepth: Number.isFinite(+saved.offsetDepth) ? +saved.offsetDepth : 0,
      offsetAlong: Number.isFinite(+saved.offsetAlong) ? +saved.offsetAlong : 0,
      offsetHeight: Number.isFinite(+saved.offsetHeight) ? +saved.offsetHeight : 0,
    };
  }

  updateHalicBuildingEdit(key, value) {
    const buildingId = this.state.halicSelectedBuilding;
    const next = { ...this.halicBuildingEdit(buildingId), [key]: value };
    this.setState({ halicBuildingEdits: { ...(this.state.halicBuildingEdits || {}), [buildingId]: next } }, () => {
      this.save();
      this.applyHalicBuildingEdits();
    });
  }

  applyHalicBuildingEdits() {
    if (this._halicConferenceLayer && this._halicConferenceLayer.syncBuildingEdits) {
      this._halicConferenceLayer.syncBuildingEdits();
    } else if (this.map) this.map.triggerRepaint();
  }

  resetHalicBuildingEdit() {
    const buildingId = this.state.halicSelectedBuilding;
    const edits = { ...(this.state.halicBuildingEdits || {}) };
    delete edits[buildingId];
    this.setState({ halicBuildingEdits: edits }, () => {
      this.save();
      this.applyHalicBuildingEdits();
    });
  }

  applyHalicStyle() {
    if (!this._halicConferenceLayer) return;
    if (this._halicConferenceLayer.syncMaterials) this._halicConferenceLayer.syncMaterials();
    if (this._halicConferenceLayer.syncLight) this._halicConferenceLayer.syncLight();
  }

  applyHalicRotation() {
    if (this.map) this.map.triggerRepaint();
  }

  applyHalicPosition() {
    if (this.map) this.map.triggerRepaint();
  }

  resetHalicPosition() {
    this.setState({ halicOffsetEast: 0, halicOffsetNorth: 0, halicOffsetHeight: 0 }, () => {
      this.save();
      this.applyHalicPosition();
    });
  }

  scheduleBuildingShadows() {
    clearTimeout(this._shadowGeometryTimer);
    // 光照滑块拖动时合并连续刷新，避免每个输入帧都重算数百栋建筑。
    this._shadowGeometryTimer = setTimeout(() => this.refreshBuildingShadows(), 64);
  }

  // 视图转换期间使用节流而不是防抖，避免连续 zoom 事件把投影更新一直推迟到建筑生长结束。
  scheduleTransitionShadows() {
    if (this._transitionShadowTimer) return;
    const now = (env.performance && performance.now) ? performance.now() : Date.now();
    const elapsed = now - (this._lastTransitionShadowAt || 0);
    const delay = Math.max(0, 120 - elapsed);
    this._transitionShadowTimer = setTimeout(() => {
      this._transitionShadowTimer = null;
      this._lastTransitionShadowAt = (env.performance && performance.now) ? performance.now() : Date.now();
      this.refreshBuildingShadows();
    }, delay);
  }

  // 投影始终读取当前视野中的原始建筑瓦片；圆角白模只负责显示，不能截断投影覆盖范围。
  async shadowSourceBuildings(stale=()=>false) {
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
      const extra = env.HALIC_ORDINARY_BUILDINGS_V1;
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
    let sliceStart=performance.now();
    for (const feature of raw) {
      if(performance.now()-sliceStart>=4){await new Promise(r=>globalThis.setTimeout(r,0));if(stale())return null;sliceStart=performance.now();}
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
    if(stale())return null;
    candidates.sort((a, b) => a.distanceSq - b.distanceSq);
    const features = candidates.slice(0, 1800).map(item => item.feature);
    this._shadowFallbackFeatures = features;
    this._shadowFallbackAt = now;
    this._shadowFallbackVersion = (this._shadowFallbackVersion || 0) + 1;
    return features.length ? features : rounded;
  }

  async refreshBuildingShadows() {
    const m = this.map;
    // CanvasSource 参与样式加载时，isStyleLoaded() 可能短暂保持 false；
    // 只要目标 source 已存在就可以安全更新，避免投影刷新形成循环等待。
    if (!m || !env.turf) return;
    const source = m.getSource('sh-building-shadows');
    if (!source) return;
    const revision=this._shadowRevision=(this._shadowRevision||0)+1;
    const camera=()=>JSON.stringify([m.getCenter(),m.getZoom(),m.getPitch(),m.getBearing()]);
    const view=camera(),stateKey=JSON.stringify([this.state.altitude,this.state.shadowRange,this.state.azimuth]);
    const stale=()=>disposed||this.map!==m||revision!==this._shadowRevision||camera()!==view||stateKey!==JSON.stringify([this.state.altitude,this.state.shadowRange,this.state.azimuth])||m.getSource('sh-building-shadows')!==source;
    const buildings = await this.shadowSourceBuildings(stale);
    if(!buildings||stale())return;
    if (!buildings.length) {
      source.setData({ type: 'FeatureCollection', features: [] });
      this._shadowFeatures = [];
      this.renderShadowRaster([]);
      this._shadowGeometryKey = '';
      return;
    }

    const altitude = Math.max(8, Math.min(90, this.state.altitude));
    const range = Math.max(0.5, Math.min(4, this.state.shadowRange));
    const bearing = (this.state.azimuth + 180) % 360;
    const zoom = m.getZoom();
    // 与普通建筑的 cubic-bezier 生长严格同步，避免投影被第二套缓动重复压小。
    const growth = this.ordinaryBuildingGrowthScale(zoom);
    const key = [this._roundedBuildingVersion || 0, this._shadowFallbackVersion || 0, bearing.toFixed(1), altitude.toFixed(1), range.toFixed(2), growth.toFixed(2)].join(':');
    if (key === this._shadowGeometryKey) return;


    const tanAltitude = Math.max(0.14, Math.tan(altitude * Math.PI / 180));
    // 参考图中高层建筑拥有明显长投影；范围参数只控制合理上限，异常轮廓仍由下方校验拦截。
    const maxDistance = 28 + range * 32;
    const shadows = [];
    let sliceStart=performance.now();
    for (const building of buildings) {
      if (shadows.length >= 1600) break;
      const fullHeight = Math.max(3, +(building.properties && building.properties.height) || 6);
      const height = fullHeight * growth;
      if (growth <= 0.001 || !building.geometry) continue;
      // 复合建筑必须逐个 Polygon 处理；禁止把相距很远的多个体块做一次总凸包。
      const polygonParts = building.geometry.type === 'Polygon'
        ? [building.geometry.coordinates]
        : (building.geometry.type === 'MultiPolygon' ? building.geometry.coordinates : []);
      for (const coordinates of polygonParts) {
        if(performance.now()-sliceStart>=4){await new Promise(r=>globalThis.setTimeout(r,0));if(stale())return;sliceStart=performance.now();}
        if (shadows.length >= 1600 || !coordinates || !coordinates[0] || coordinates[0].length < 4) break;
        try {
          const part = turf.polygon(coordinates, building.properties || {});
          const footprintArea = turf.area(part);
          if (footprintArea < 2) continue;

          // 拒绝尺寸异常的瓦片/复合轮廓，防止单个坏要素覆盖整块地面。
          const box = turf.bbox(part);
          const midLat = (box[1] + box[3]) * 0.5 * Math.PI / 180;
          const widthMeters = Math.abs(box[2] - box[0]) * 111320 * Math.cos(midLat);
          const heightMeters = Math.abs(box[3] - box[1]) * 111320;
          const maxDimension = Math.max(widthMeters, heightMeters);
          if (!Number.isFinite(maxDimension) || maxDimension > 480 || footprintArea > 140000) continue;

          // 普通建筑以 50% 显示高度投影；高楼更长、低楼更短，并与生长进度同步。
          const displayHeight = height * 0.5;
          // 先计算完整建筑的最终投影长度，再乘同一个 growth；避免最小长度让投影抢在建筑前出现。
          const fullDisplayHeight = fullHeight * 0.5;
          const fullDistance = Math.min(maxDistance, Math.max(3.5, fullDisplayHeight * 1.15 / tanAltitude * range));
          const distance = fullDistance * growth;
          const shifted = turf.transformTranslate(part, distance, bearing, { units: 'meters', mutate: false });
          const points = [];
          // 只使用当前体块的外环，洞口和其他体块不会被错误连接成超大投影面。
          for (const coord of coordinates[0]) points.push(turf.point(coord));
          const shiftedOuter = shifted.geometry && shifted.geometry.coordinates && shifted.geometry.coordinates[0];
          if (!shiftedOuter) continue;
          for (const coord of shiftedOuter) points.push(turf.point(coord));
          const swept = turf.convex(turf.featureCollection(points));
          if (!swept) continue;

          // 最后一层面积保护：异常投影直接丢弃，不允许污染整张地图。
          const sweptArea = turf.area(swept);
          const safeArea = Math.max(18000, footprintArea * 10 + maxDimension * distance * 3);
          if (!Number.isFinite(sweptArea) || sweptArea > safeArea) continue;
          // 参考图中高层投影不会因长度增加而消失，给予高层略高的可见权重。
          const opacityWeight = Math.min(1.12, 0.82 + displayHeight / 600);
          swept.properties = { height, distance, opacityWeight };
          shadows.push(swept);
        } catch (e) {}
      }
    }
    if(stale())return;
    this._shadowGeometryKey=key;
    this._shadowFeatures = shadows;
    source.setData({ type: 'FeatureCollection', features: shadows });
    this.renderShadowRaster(shadows);
  }

  scheduleShadowRaster() {
    clearTimeout(this._shadowRasterTimer);
    this._shadowRasterTimer = setTimeout(() => this.renderShadowRaster(this._shadowFeatures || []), 42);
  }

  shadowRasterOpacity() {
    const m = this.map;
    if (!m || m.getZoom() < 15) return 0;
    const softNorm = Math.max(0, Math.min(1, this.state.shadowSoftness / 2));
    const altitudeFactor = (90 - Math.max(4, Math.min(90, this.state.altitude))) / 86;
    const softnessCompensation = 1 + softNorm * 0.1;
    // Z15 时建筑已经具有 8% 的接地高度，投影同步出现但不再被二次压到仅 8% 浓度。
    // Z15→Z15.65 只负责把可见浓度平滑补齐；投影长度仍在几何层严格跟随建筑生长。
    const zoomProgress = Math.max(0, Math.min(1, (m.getZoom() - 15) / 0.65));
    const easedVisibility = zoomProgress * zoomProgress * (3 - 2 * zoomProgress);
    const zoomVisibility = 0.42 + easedVisibility * 0.58;
    return Math.max(0, Math.min(0.88,
      this.state.shadowStrength * (0.9 + altitudeFactor * 0.18) * softnessCompensation * zoomVisibility));
  }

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
    this._shadowCanvasPauseTimer = setTimeout(() => {
      try {
        m.triggerRepaint();
        if (source.pause) source.pause();
      } catch (e) {}
    }, 520);
  }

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

  applyDistricts() {
    const m = this.map;
    if (!m || !m.getLayer('sh-districts')) return;
    try { m.setLayoutProperty('sh-districts', 'visibility', this.state.districts ? 'visible' : 'none'); } catch (e) {}
  }

  // 标注文字：按类别分别着色——行政（地名）、主干道、次干道；描边（光晕）色统一
  applyLabelColors() {
    const m = this.map;
    if (!m) return;
    const { placeColor, roadMajorColor, roadMinorColor, labelHalo } = this.state;
    // 道路名图层内按 class 区分主/次干道（数据驱动表达式，逐要素着色）
    const roadExpr = ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], roadMajorColor, roadMinorColor];
    for (const L of (m.getStyle().layers || [])) {
      if (L.type !== 'symbol') continue;
      const id = L.id, sl = L['source-layer'] || '';
      const isRoad = sl === 'transportation_name' || id.includes('highway-name') || id.includes('-name-') || id.includes('shield');
      try { m.setPaintProperty(id, 'text-color', isRoad ? roadExpr : placeColor); } catch (e) {}
      try { m.setPaintProperty(id, 'text-halo-color', labelHalo); } catch (e) {}
    }
  }

  // 把缩放系数分配进表达式：text-size 多为 zoom 插值，zoom 只能位于顶层 interpolate/step，
  // 因此不能整体乘以系数，而要把系数乘进各个输出档位。
  scaleSize(v, scale) {
    if (typeof v === 'number') return v * scale;
    if (Array.isArray(v)) {
      const op = v[0];
      if (op === 'interpolate' || op === 'interpolate-hcl' || op === 'interpolate-lab') {
        const out = v.slice();
        for (let i = 4; i < out.length; i += 2) out[i] = this.scaleSize(out[i], scale);
        return out;
      }
      if (op === 'step') {
        const out = v.slice();
        for (let i = 2; i < out.length; i += 2) out[i] = this.scaleSize(out[i], scale);
        return out;
      }
      return ['*', v, scale]; // 非 zoom 顶层表达式（如要素驱动）可安全包裹
    }
    return v;
  }

  // 文字字号：在每个符号图层原始 text-size 基础上乘以缩放系数（首次捕获原值，避免叠加）
  applyLabelSize() {
    const m = this.map;
    if (!m) return;
    if (!this._origTextSize) this._origTextSize = {};
    const scale = this.state.labelSize;
    for (const L of (m.getStyle().layers || [])) {
      if (L.type !== 'symbol') continue;
      const id = L.id;
      if (!(id in this._origTextSize)) {
        let ts;
        try { ts = m.getLayoutProperty(id, 'text-size'); } catch (e) {}
        this._origTextSize[id] = (ts === undefined || ts === null) ? 16 : ts;
      }
      try { m.setLayoutProperty(id, 'text-size', this.scaleSize(this._origTextSize[id], scale)); } catch (e) {}
    }
  }

  // 道路文字数量：通过沿线标注间距控制密度，0% 时完全隐藏。
  applyRoadLabelDensity() {
    const m = this.map;
    if (!m) return;
    const density = Math.max(0, Math.min(1, this.state.roadLabelDensity));
    const spacing = Math.round(1800 - density * 1620); // 低密度间距大，高密度间距小
    for (const L of (m.getStyle().layers || [])) {
      if (L.type !== 'symbol') continue;
      const id = L.id, sl = L['source-layer'] || '';
      const isRoad = sl === 'transportation_name' || id.includes('highway-name') || id.includes('-name-') || id.includes('shield');
      if (!isRoad) continue;
      try { m.setLayoutProperty(id, 'visibility', density <= 0.01 ? 'none' : 'visible'); } catch (e) {}
      if (density <= 0.01) continue;
      try { m.setLayoutProperty(id, 'symbol-placement', 'line'); } catch (e) {}
      try { m.setLayoutProperty(id, 'symbol-spacing', spacing); } catch (e) {}
      try { m.setLayoutProperty(id, 'text-allow-overlap', false); } catch (e) {}
      try { m.setLayoutProperty(id, 'text-ignore-placement', false); } catch (e) {}
      try { m.setLayoutProperty(id, 'symbol-avoid-edges', true); } catch (e) {}
    }
  }

  themeValues(mode) {
    const shared = {
      roadOutlineWidth: 0,
      road3DDarken: 0.05,
      greenParkOpacity: 0.5,
      greenWoodOpacity: 0.49,
      greenGrassOpacity: 0.28,
      greenOtherOpacity: 0.42,
      districts: false,
      roadLabelDensity: 0.05,
      labelSize: 0.65,
      lightColor: '#ffffff',
      intensity: 0,
      azimuth: 164,
      altitude: 45,
      shadow: true,
      shadowStrength: 0.04,
      shadowRange: 3.35,
      shadowSoftness: 0,
      pearlBrightness: 4,
      pearlLightMatch: 1,
    };
    if (mode === 'dark') {
      return {
        ...shared,
        themeMode: 'dark',
        ground: '#2b2b2b',
        road: '#34383c',
        roadOutline: '#34383c',
        water: '#384657',
        green: '#689556',
        placeColor: '#a6a6a6',
        roadMajorColor: '#8f8f8f',
        roadMinorColor: '#5c5c5c',
        labelHalo: '#4f4f4f',
        skyColor: '#396184',
        building: '#2b2d31',
        buildingGlow: 0.5,
        buildingShadeStrength: 0.71,
        buildingGradient: 0.28,
        buildingTopLight: 0.9,
        buildingBottomLight: 0.85,
        buildingFillLight: 0.65,
        buildingEdgeShadow: 0.5,
        pearlColor: '#2b2d31',
        pearlGlow: 1,
        pearlRoughness: 1,
        pearlFillLight: -1,
        shadowColor: '#3c3f44',
      };
    }
    return {
      ...shared,
      themeMode: 'light',
      ground: '#eff2f6',
      road: '#eaedf1',
      roadOutline: '#eff2f6',
      water: '#cee3fd',
      green: '#86ea61',
      placeColor: '#c2c2c2',
      roadMajorColor: '#9e9e9e',
      roadMinorColor: '#999999',
      labelHalo: '#ffffff',
      skyColor: '#c2e3ff',
      building: '#ffffff',
      buildingGlow: 1,
      buildingShadeStrength: 0.2,
      buildingGradient: 0.35,
      buildingTopLight: 1,
      buildingBottomLight: 1,
      buildingFillLight: 1,
      buildingEdgeShadow: 1,
      pearlColor: '#ffffff',
      pearlGlow: 0.02,
      pearlRoughness: 0.92,
      pearlFillLight: 0,
      shadowColor: '#777a7e',
    };
  }

  applyThemeMode(mode) {
    this.setState(this.themeValues(mode), () => {
      this.applyColors();
      this.applySky();
      this.applyLabelColors();
      this.applyLabelSize();
      this.applyRoadLabelDensity();
      this.applyBuildingMaterial();
      this.applyLight();
      this.applyPearlStyle();
      this.applyShadow();
      this.applyDistricts();
      this.save();
    });
  }

  savePresets() {}

  saveScheme() {
    const s = this.state;
    const name = (s.schemeName || '').trim() || ('配色 ' + (s.presets.length + 1));
    const colors = { ground: s.ground, road: s.road, roadOutline: s.roadOutline, roadOutlineWidth: s.roadOutlineWidth, road3DDarken: s.road3DDarken, water: s.water, green: s.green, greenParkOpacity: s.greenParkOpacity, greenWoodOpacity: s.greenWoodOpacity, greenGrassOpacity: s.greenGrassOpacity, greenOtherOpacity: s.greenOtherOpacity, building: s.building, buildingGlow: s.buildingGlow, buildingShadeStrength: s.buildingShadeStrength, buildingGradient: s.buildingGradient, buildingTopLight: s.buildingTopLight, buildingBottomLight: s.buildingBottomLight, buildingFillLight: s.buildingFillLight, buildingEdgeShadow: s.buildingEdgeShadow, pearlColor: s.pearlColor, pearlBrightness: s.pearlBrightness, pearlGlow: s.pearlGlow, pearlRoughness: s.pearlRoughness, pearlFillLight: s.pearlFillLight, pearlLightMatch: s.pearlLightMatch, pearlModelVersion: s.pearlModelVersion, halicStoneColor: s.halicStoneColor, halicRoofColor: s.halicRoofColor, halicMetalColor: s.halicMetalColor, halicGlassColor: s.halicGlassColor, halicPlantColor: s.halicPlantColor, halicTextureBrightness: s.halicTextureBrightness, halicTextureSaturation: s.halicTextureSaturation, halicTextureContrast: s.halicTextureContrast, halicRoughness: s.halicRoughness, halicBrightness: s.halicBrightness, halicModelScale: s.halicModelScale, halicRotation: s.halicRotation, halicOffsetEast: s.halicOffsetEast, halicOffsetNorth: s.halicOffsetNorth, halicOffsetHeight: s.halicOffsetHeight, skyColor: s.skyColor, shadowColor: s.shadowColor, placeColor: s.placeColor, roadMajorColor: s.roadMajorColor, roadMinorColor: s.roadMinorColor, roadLabelDensity: s.roadLabelDensity, labelHalo: s.labelHalo, labelSize: s.labelSize, lightColor: s.lightColor };
    const presets = [...s.presets.filter(p => p.name !== name), { name, colors }];
    this.setState({ presets, schemeName: '' }, () => this.savePresets());
  }

  applyScheme(colors) {
    this.setState({ ...colors }, () => { this.applyColors(); this.applySky(); this.applyLabelColors(); this.applyLabelSize(); this.applyRoadLabelDensity(); this.applyLight(); this.applyHalicStyle(); this.applyShadow(); this.save(); });
  }

  removeScheme(name) {
    const presets = this.state.presets.filter(p => p.name !== name);
    this.setState({ presets }, () => this.savePresets());
  }

  applyChinese() {
    const m = this.map;
    for (const L of (m.getStyle().layers || [])) {
      if (L.type !== 'symbol') continue;
      const tf = L.layout && L.layout['text-field'];
      if (tf === undefined || tf === null) continue;
      try { m.setLayoutProperty(L.id, 'text-field', ['coalesce', ['get', 'name:zh'], ['get', 'name:zh-Hans'], ['get', 'name']]); } catch (e) {}
    }
  }

  // Z4 世界视角只保留国家名称。其他文字图层从 Z5 起恢复，避免城市、
  // 省州、水域等名称与国家名称争夺视觉层级。
  limitWorldLabelsAtZ4(layer) {
    const m = this.map;
    if (!m || !layer || layer.type !== 'symbol') return;
    const textField = layer.layout && layer.layout['text-field'];
    if (textField === undefined || textField === null) return;
    const id = String(layer.id || '').toLowerCase();
    const sl = String(layer['source-layer'] || '').toLowerCase();
    const filterText = JSON.stringify(layer.filter || []).toLowerCase();
    const isCountry = /country/.test(id) || (sl === 'place' && /"country"/.test(filterText));
    if (isCountry) return;
    if (!this._worldLabelZoomRanges) this._worldLabelZoomRanges = {};
    if (!this._worldLabelZoomRanges[layer.id]) {
      this._worldLabelZoomRanges[layer.id] = {
        min: Number.isFinite(layer.minzoom) ? layer.minzoom : 0,
        max: Number.isFinite(layer.maxzoom) ? layer.maxzoom : 24,
      };
    }
    const range = this._worldLabelZoomRanges[layer.id];
    try {
      if (range.max <= 5) m.setLayoutProperty(layer.id, 'visibility', 'none');
      else m.setLayerZoomRange(layer.id, Math.max(range.min, 5), range.max);
    } catch (e) {}
  }

  tuneLabels() {
    const m = this.map;
    for (const L of (m.getStyle().layers || [])) {
      if (L.type !== 'symbol') continue;
      this.limitWorldLabelsAtZ4(L);
      const id = L.id, sl = L['source-layer'] || '';
      const isPoi = sl === 'poi' || /^poi/.test(id) || id.includes('poi') || id.includes('aerodrome');
      const isHouse = sl === 'housenumber' || id.includes('housenumber');
      const isRoad = sl === 'transportation_name' || id.includes('highway-name') || id.includes('-name-') || id.includes('shield');
      const isPlace = sl === 'place' || id.includes('place');
      try {
        // 只保留道路与地名/区域文字，隐藏 POI 与门牌
        if (isPoi || isHouse) { m.setLayoutProperty(id, 'visibility', 'none'); continue; }
        if (isRoad) {
          this.soft(id, '#3f3f3b', 1);
          // 沿道路排布并参与碰撞检测，避免 point 模式在每个分段或瓦片上重复生成同一道路名称。
          try { m.setLayoutProperty(id, 'symbol-placement', 'line'); } catch (e) {}
          try { m.setLayoutProperty(id, 'text-pitch-alignment', 'viewport'); } catch (e) {}
          try { m.setLayoutProperty(id, 'text-rotation-alignment', 'map'); } catch (e) {}
          try { m.setLayoutProperty(id, 'text-anchor', 'center'); } catch (e) {}
          try { m.setLayoutProperty(id, 'text-allow-overlap', false); } catch (e) {}
          try { m.setLayoutProperty(id, 'text-ignore-placement', false); } catch (e) {}
          try { m.setLayoutProperty(id, 'symbol-avoid-edges', true); } catch (e) {}
          // 去掉高速/道路文字下的白色框（描边底框与盾牌图标）
          try { m.setPaintProperty(id, 'text-halo-width', 0); } catch (e) {}
          try { m.setPaintProperty(id, 'icon-opacity', 0); } catch (e) {}
          // Z11 总览只显市/区名；道路名 Z13 起才出现
          try { m.setLayerZoomRange(id, 13, 24); } catch (e) {}
          // 降噪：仅保留主干道名称（小路/支路名称隐藏，便于叠加信息）；Z16+ 放出次干道
          try {
            const base = m.getFilter(id);
            const f = ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], true, false];
            m.setFilter(id, base ? ['all', base, f] : f);
          } catch (e) {}
          continue;
        }
        if (isPlace) {
          this.soft(id, '#5f5f5b', 0.95);
          // Liberty 的 city/town/village 地名在低缩放层级使用 circle_11_black 图标。
          // Z10 以下只保留地域名称文字，隐藏文字下方的小黑点；Z10 以上原样式本就不显示该圆点。
          const iconImage = L.layout && L.layout['icon-image'];
          if (/circle[^"']*black/i.test(JSON.stringify(iconImage || ''))) {
            try { m.setPaintProperty(id, 'icon-opacity', ['step', ['zoom'], 0, 10, 1]); } catch (e) {}
          }
          // 街道/街道办等子级地名（suburb/neighbourhood/quarter/village）推到 Z13 起；Z11-12 仅留市/区名
          const sub = /(suburb|neighbou?rhood|quarter|village|hamlet|islet|locality)/.test(id);
          // 兜底：按名称过滤掉以「街道/镇/乡/村」结尾的要素（这些是子级行政名）
          try {
            const base = m.getFilter(id);
            const nm = ['coalesce', ['get', 'name:zh'], ['get', 'name'], ''];
            const noStreet = ['!', ['in', '街道', nm]];
            // 去掉社区/小区名称：按 class 剔除社区级地名，并用中文名兜底
            const notCommunityClass = ['!', ['in', ['get', 'class'], ['literal', ['suburb', 'neighbourhood', 'neighborhood', 'quarter', 'hamlet', 'isolated_dwelling']]]];
            const noCommunityName = ['all', ['!', ['in', '社区', nm]], ['!', ['in', '小区', nm]], ['!', ['in', '新村', nm]], ['!', ['in', '苑', nm]], ['!', ['in', '家园', nm]]];
            const lowZoomFilter = ['any', ['>=', ['zoom'], 13], ['all', noStreet, ['!', ['in', '镇', nm]]]];
            const f = ['all', notCommunityClass, noCommunityName, lowZoomFilter];
            m.setFilter(id, base ? ['all', base, f] : f);
          } catch (e) {}
          if (sub) { try { m.setLayerZoomRange(id, 13, 24); } catch (e) {} }
          continue;
        }
        this.soft(id, '#7a7a76', 0.9);
      } catch (e) {}
    }
  }
  // 移除道路方向箭头与单行线箭头，保留道路名称与普通地名标注。
  hideRoadArrows() {
    const m = this.map;
    if (!m) return;
    for (const L of (m.getStyle().layers || [])) {
      const id = String(L.id || '');
      const sl = String(L['source-layer'] || '');
      const icon = L.layout && L.layout['icon-image'];
      const iconText = icon === undefined ? '' : JSON.stringify(icon);
      const arrowNamed = /(oneway|one-way|arrow|direction)/i.test(id);
      const arrowIcon = L.type === 'symbol' && /(oneway|one-way|arrow|direction)/i.test(iconText)
        && (sl === 'transportation' || sl === 'transportation_name' || /road|highway|bridge|tunnel/i.test(id));
      if (!arrowNamed && !arrowIcon) continue;
      try { m.setLayoutProperty(id, 'visibility', 'none'); } catch (e) {
        try { m.setPaintProperty(id, 'icon-opacity', 0); } catch (_) {}
      }
    }
  }

  soft(id, color, opacity) {
    const m = this.map;
    try { m.setPaintProperty(id, 'text-color', color); } catch (e) {}
    try { m.setPaintProperty(id, 'text-halo-color', 'rgba(255,255,255,0.9)'); } catch (e) {}
    try { m.setPaintProperty(id, 'text-halo-width', 1); } catch (e) {}
    try { m.setPaintProperty(id, 'text-opacity', opacity); } catch (e) {}
  }

  set(key, val, fn) {
    this.setState({ [key]: val }, () => { if (fn) fn.call(this); this.save(); });
  }

  updatePitchFromControl(value) {
    const next = Math.max(15, Math.min(75, +value || 45));
    this._pendingPitch = next;
    this._pitchAdjusting = true;
    if (!this._pitchFrame) {
      this._pitchFrame = requestAnimationFrame(() => {
        this._pitchFrame = null;
        const pitch = this._pendingPitch;
        if (this.state.pitch !== pitch) this.setState({ pitch });
        if (this.map && this.state.viewMode === '3d') {
          this._settingPitch = true;
          this.map.setPitch(pitch);
          this._settingPitch = false;
        }
      });
    }
    clearTimeout(this._pitchEndTimer);
    this._pitchEndTimer = setTimeout(() => {
      this._pitchAdjusting = false;
      this.refreshRoundedBuildings();
      this.scheduleBuildingShadows();
      this.save();
    }, 220);
  }

  applyViewModeStyles() {
    this.applyColors();
    this.applySky();
    this.applyBuildingMaterial();
    this.applyShadow();
  }

  stopCamera() {
    // Cancellation is not natural flight completion; do not start a nested ease in moveend.
    if (this._locationSettle) {
      this.map.off('moveend', this._locationSettle);
      this._locationSettle = null;
    }
    this._locationTransitFlat = false;
    const setting=this._settingPitch;this._settingPitch=true;this._flying=false;
    try { this.map.stop(); } finally { this._settingPitch=setting; }
  }

  switchViewMode(mode) {
    if (mode !== '2d' && mode !== '3d') return;
    const m = this.map;
    if (mode === this.state.viewMode && m && !m.isMoving() && Math.abs(m.getPitch() - this.targetPitch()) < 0.01) return;
    // 切换维度只改变俯仰角，精确沿用切换瞬间的缩放等级和中心点。
    const currentZoom = m ? m.getZoom() : this.state.zoom;
    const currentBearing = m ? m.getBearing() : this.state.bearing;
    const currentCenter = m ? m.getCenter().toArray() : config.center;
    const token = this._viewToken = (this._viewToken || 0) + 1;
    if (m) this.stopCamera();
    if (mode === '3d') {
      this.setState({ viewMode: '3d' }, () => {
        this.applyViewModeStyles();
        if (m) {
          this._flying = true;
          m.easeTo({ center: currentCenter, zoom: currentZoom, pitch: this.state.pitch,
            bearing: currentBearing, duration: 1000, essential: true });
        }
        this.save();
      });
      return;
    }
    this.setState({ viewMode: '2d' }, () => {
      if (!m) { this.applyViewModeStyles(); this.save(); return; }
      const finish = () => {
        if (token !== this._viewToken || this.state.viewMode !== '2d') return;
        this.applyViewModeStyles();
        this.save();
      };
      if (Math.abs(m.getPitch()) < 0.2) {
        finish();
      } else {
        this._flying = true;
        m.once('moveend', finish);
        m.easeTo({ center: currentCenter, zoom: currentZoom, pitch: 0, bearing: currentBearing, duration: 850, essential: true });
      }
    });
  }

  resetView() {
    const m = this.map;
    this._viewToken = (this._viewToken || 0) + 1;
    if (m) this.stopCamera();
    this.setState({ viewMode: '2d', bearing: 0 }, () => {
      this.applyViewModeStyles();
      if (m) {
        this._flying = true;
        m.flyTo({ center: config.center, zoom: 11, pitch: 0, bearing: 0, duration: 1400, essential: true });
      }
      this.save();
    });
  }

  restoreCamera(v) {
    this._viewToken = (this._viewToken || 0) + 1;
    this._locationToken = (this._locationToken || 0) + 1;
    if (this._pitchFrame) cancelAnimationFrame(this._pitchFrame);
    clearTimeout(this._pitchEndTimer);this._pitchFrame=null;this._pitchAdjusting=false;
    this.stopCamera();
    Object.assign(this.state,{viewMode:v.mode,pitch:v.targetPitch,bearing:v.bearing,zoom:v.zoom});
    this._settingPitch=true;this._flying=true;
    try { this.map.jumpTo({center:v.center,zoom:v.zoom,bearing:v.bearing,pitch:v.pitch}); }
    finally { this._settingPitch=false;this._flying=false; }
  }

  flyTo(lng, lat, name, options = {}) {
    const token = this._locationToken = (this._locationToken || 0) + 1;
    this.setState({ searchStatus: '已定位：' + name, viewMode: '3d' }, () => {
      this.applyViewModeStyles();
      if (this.map) {
        const map = this.map;
        this.stopCamera();
        this._flying = true;
        // 面板展开时把建筑焦点向左移动，避免目标落在参数面板下方。
        const focusOffset = [options.offsetX ?? (this.state.collapsed ? 0 : -145), options.offsetY ?? 28];
        const targetZoom = options.zoom ?? 17.8;
        const targetPitch = this.state.pitch;
        const distance = map.getCenter().distanceTo(new maplibregl.LngLat(lng, lat));
        const isLongHaul = distance > 1200000;

        if (isLongHaul) {
          // 跨洲时退到全球视野并临时回正俯仰：缩短路径、让低级别底图持续覆盖画面，避免高俯仰下的空白中场。
          this._locationTransitFlat = true;
          const settlePitch = () => {
            if (this._locationSettle === settlePitch) this._locationSettle = null;
            if (token !== this._locationToken || !this.map) return;
            this._flying = true;
            this.map.easeTo({ pitch: targetPitch, bearing: this.state.bearing,
              duration: 260, easing: t => 1 - Math.pow(1 - t, 3), essential: true });
          };
          this._locationSettle = settlePitch;
          map.once('moveend', settlePitch);
          map.flyTo({ center: [lng, lat], zoom: targetZoom, pitch: 0,
            bearing: this.state.bearing, offset: focusOffset, minZoom: 2.8,
            duration: 920, easing: t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
            essential: true });
        } else {
          map.flyTo({ center: [lng, lat], zoom: targetZoom, pitch: targetPitch,
            bearing: this.state.bearing, offset: focusOffset, duration: 1050,
            easing: t => 1 - Math.pow(1 - t, 3), essential: true });
        }
      }
      this.save();
    });
  }

  async doSearch() {
    const q = (this.state.query || '').trim();
    if (!q) return;
    const hit = this.PRESETS.find(p => p.name.includes(q) || q.includes(p.name));
    if (hit) { this.flyTo(hit.lng, hit.lat, hit.name, hit); return; }
    this.setState({ searchStatus: '搜索中…' });
    try {
      const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=zh-CN&bounded=1&viewbox=120.85,31.55,122.05,30.70&q=' + encodeURIComponent(q);
      const r = await fetch(url, { headers: { 'Accept': 'application/json' } });
      const j = await r.json();
      if (j && j[0]) this.flyTo(+j[0].lon, +j[0].lat, q);
      else this.setState({ searchStatus: '未找到「' + q + '」，试试更具体的名称' });
    } catch (e) {
      this.setState({ searchStatus: '搜索失败，请检查网络' });
    }
  }

}

 const engine=new SourceEngine();
 engine.onBuildingsCommitted=listener=>{
   if(disposed)return()=>{};
   buildingListeners.add(listener);
   return()=>buildingListeners.delete(listener);
 };
 engine.dispose=()=>{if(disposed)return;engine._cancelRounded?.();disposed=true;buildingListeners.clear();uploads.dispose();timers.forEach(globalThis.clearTimeout);frames.forEach(globalThis.cancelAnimationFrame);idles.forEach(id=>globalThis.cancelIdleCallback?.(id));timers.clear();frames.clear();idles.clear();engine.componentWillUnmount();engine.map=null;};
 engine.pending=()=>({timers:timers.size,frames:frames.size,idles:idles.size,disposed});
 return engine;
}
