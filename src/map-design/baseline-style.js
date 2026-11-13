import {MapExperience} from '../map/map-experience.js';
// Design-reference port, not production component code. Source SHA256 b7058768ae9dcac008b942059caf885a23657c759a1f93181777f8e0e3a050b7
import maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export const styleMethods={
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:505
adjust(...args) { return MapExperience.prototype.adjust.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:512
mix(...args) { return MapExperience.prototype.mix.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:517
vecSource(...args) { return MapExperience.prototype.vecSource.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:523
materialBuildingColor(...args) { return MapExperience.prototype.materialBuildingColor.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:529
buildingDepthPalette(...args) { return MapExperience.prototype.buildingDepthPalette.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:547
buildingDepthColorExpression(...args) { return MapExperience.prototype.buildingDepthColorExpression.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:554
rawBuildingDepthColorExpression(...args) { return MapExperience.prototype.rawBuildingDepthColorExpression.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:561
buildingTurnShadowColor(...args) { return MapExperience.prototype.buildingTurnShadowColor.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:566
landmarkBuildingColor() {
    const base = this.materialBuildingColor();
    return ['match', ['get', 'tone'],
      'light', this.mix(base, '#ffffff', 0.12),
      'shade', this.adjust(base, -0.055),
      base];
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:711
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
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:732
buildingGrowthExpression(...args) { return MapExperience.prototype.buildingGrowthExpression.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:739
ordinaryBuildingGrowthScale(...args) { return MapExperience.prototype.ordinaryBuildingGrowthScale.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:761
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
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:783
roadTransitionColor(...args) { return MapExperience.prototype.roadTransitionColor.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1512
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
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1533
isWorldGroundTextureLayer(...args) { return MapExperience.prototype.isWorldGroundTextureLayer.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1547
limitWorldGroundTexture(...args) { return MapExperience.prototype.limitWorldGroundTexture.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1569
rememberBaseFillPaint(...args) { return MapExperience.prototype.rememberBaseFillPaint.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1586
restoreBaseFillPaint(...args) { return MapExperience.prototype.restoreBaseFillPaint.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1595
rememberBaseLineColor(...args) { return MapExperience.prototype.rememberBaseLineColor.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1604
setSemanticFill(...args) { return MapExperience.prototype.setSemanticFill.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1612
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
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1715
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
      if (id === 'sh-rounded-buildings-3d') {
        try { m.setLayoutProperty(id, 'visibility', showBuildings && useRoundedBuildings ? 'visible' : 'none'); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-color', this.buildingDepthColorExpression()); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-opacity', 1); } catch (e) {}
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
        try { m.setLayoutProperty(id, 'visibility', showBuildings && !useRoundedBuildings ? 'visible' : 'none'); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-color', this.rawBuildingDepthColorExpression()); } catch (e) {}
        try { m.setPaintProperty(id, 'fill-extrusion-opacity', 1); } catch (e) {}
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
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1777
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
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:1810
applyPearlStyle() {
    if (this._orientalPearlLayer && this._orientalPearlLayer.syncStyle) this._orientalPearlLayer.syncStyle();
  },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2216
applyDistricts(...args) { return MapExperience.prototype.applyDistricts.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2223
applyLabelColors(...args) { return MapExperience.prototype.applyLabelColors.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2240
scaleSize(...args) { return MapExperience.prototype.scaleSize.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2260
applyLabelSize(...args) { return MapExperience.prototype.applyLabelSize.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2278
applyRoadLabelDensity(...args) { return MapExperience.prototype.applyRoadLabelDensity.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2413
applyChinese(...args) { return MapExperience.prototype.applyChinese.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2425
limitWorldLabelsAtZ4(...args) { return MapExperience.prototype.limitWorldLabelsAtZ4.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2449
tuneLabels(...args) { return MapExperience.prototype.tuneLabels.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2515
hideRoadArrows(...args) { return MapExperience.prototype.hideRoadArrows.apply(this, args); },
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:2533
soft(...args) { return MapExperience.prototype.soft.apply(this, args); }
};
