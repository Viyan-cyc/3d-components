import * as T from 'three';
import { createPlanRaster } from './raster';
import { checkPlan, type Plan } from './field';
import { validate, type Params } from './parameters';
import { reveal } from './reveal';

export const createIndoorHeatmap = (
  input: Plan & { params: Params; stageScale?: number },
  sample: (x: number, z: number) => number,
) => { // eslint-disable-line max-lines-per-function -- Preserve the original raster API and closure.
  const data = checkPlan(input);
  const params = validate(input.params);
  const scale = input.stageScale ?? 1;
  const raster = createPlanRaster(data, params, scale, sample);
  const group = new T.Group();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const material = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    opacity: params.opacity,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const floor = new T.Mesh(new T.PlaneGeometry(), material);
  floor.raycast = () => {};
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = 2;
  group.add(floor);
  const layout = () => {
    const {
      width, height, unitsPerMeter: u, center,
    } = data;
    canvas.width = width;
    canvas.height = height;
    material.map?.dispose();
    const tex = new T.CanvasTexture(canvas);
    material.map = tex;
    tex.colorSpace = T.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = T.LinearFilter;
    material.needsUpdate = true;
    floor.scale.set(width / u, height / u, 1);
    floor.position.set((width / 2 - center.x) / u, data.floorY + 0.017, (height / 2 - center.y) / u);
  };
  layout();
  let p = 0;
  let phase = 0;
  let dead = false;
  const moving = () => params.mode === 'step' && params.dynamic;
  const playing = () => !dead && group.visible && (p < 1 || moving());
  const draw = () => {
    reveal(ctx, raster, data.aps[0], p, params.particles);
    material.map.needsUpdate = true;
  };
  const seek = (t: number) => {
    if (!Number.isFinite(t)) {
      return;
    }
    p = Math.min(1, Math.max(0, t));
    if (phase !== 0) {
      phase = 0;
      raster.paint(0);
    }
    draw();
  };
  const restart = () => {
    seek(0);
  };
  const tick = (dt: number) => {
    if (!playing() || !(dt > 0)) {
      return playing();
    }
    if (p < 1) {
      p = Math.min(1, p + dt / params.duration);
      draw();
    } else {
      phase += dt;
      if (moving()) {
        raster.paint(phase);
        draw();
      }
    }
    return playing();
  };
  return {
    group,
    setOpacity(value: number) {
      material.opacity = value;
    },
    tick,
    restart,
    seek,
    get progress() {
      return p;
    },
    get playing() {
      return playing();
    },
    get coverage() {
      return raster.coverage;
    },
    dispose() {
      if (dead) {
        return;
      }
      dead = true;
      group.removeFromParent();
      group.clear();
      floor.geometry.dispose();
      material.map?.dispose();
      material.dispose();
      canvas.width = 1;
      canvas.height = 1;
      raster.canvas.width = 1;
      raster.canvas.height = 1;
    },
  };
};
