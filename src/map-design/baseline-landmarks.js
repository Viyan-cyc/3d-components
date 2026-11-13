import {MapExperience} from '../map/map-experience.js';
// Design-reference port, not production component code. Source SHA256 b7058768ae9dcac008b942059caf885a23657c759a1f93181777f8e0e3a050b7
import maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export const landmarksMethods={
// Source 上海地图-v2.97-参数锁定-v2.1.dc.html:793
addOrientalPearlModel(beforeId) {
    if (!this.assets.pearl) return;
    const m = this.map;
    const id = 'sh-oriental-pearl-model-v3';
    if (!m || m.getLayer(id)) return;
    if (!THREE || !GLTFLoader || !this.assets.pearl) {
      this._pearlLoadAttempts = (this._pearlLoadAttempts || 0) + 1;
      if (this._pearlLoadAttempts > 150) return;
      clearTimeout(this._pearlLoadTimer);
      this._pearlLoadTimer = this.later(() => this.addOrientalPearlModel(beforeId), 80);
      return;
    }
    this._pearlLoadAttempts = 0;

    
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
      materials: [], meshes: [], model: null, ready: false,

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

        const raw = atob(owner.assets.pearl);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        const loader = new GLTFLoader();
        loader.parse(bytes.buffer, '', (gltf) => {
          if(owner.disposed){gltf.scene.traverse(obj=>{obj.geometry?.dispose();const mats=Array.isArray(obj.material)?obj.material:[obj.material];for(const mat of mats)mat?.dispose();});return;}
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
              const sourceGeometry=obj.geometry;obj.geometry = sourceGeometry.clone();sourceGeometry.dispose();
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
            const originals=Array.isArray(obj.material)?obj.material:[obj.material];for(const old of originals)old?.dispose();
            obj.material = material;
            obj.castShadow = false;
            obj.receiveShadow = false;
            this.materials.push(material);
            this.meshes.push(obj);
          });
          this.scene.add(this.model);
          this.ready = true;
          this.syncStyle();
          map.triggerRepaint();
        }, (error) => {
          this.loadError = String(error && error.message ? error.message : error);
          owner.assetError=error;owner.onFailure(error);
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
        this.renderer.resetState();
        this.renderer.render(this.scene, this.camera);
      },

      onRemove() {
        for (const material of this.materials) material.dispose();
        if (this.model) this.model.traverse((obj) => { if (obj.geometry) obj.geometry.dispose(); });
        if (this.renderer) this.renderer.dispose();
      },
    };

    this._orientalPearlLayer = layer;
    try { m.addLayer(layer, beforeId); } catch (e) { m.addLayer(layer); }
  }
};
