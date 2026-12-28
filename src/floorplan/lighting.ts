import * as T from 'three';
import type { FloorPlan } from './index';
import type { XY } from './walls';

// One local-space irradiance atlas for all static meshes, independent of camera and world pose.
export const bakeLighting = (home: FloorPlan) => {
  const canvas = document.createElement('canvas');
  const size = home.bounds.getSize(new T.Vector3());
  const center = home.bounds.getCenter(new T.Vector3());
  const span = Math.max(size.x, size.z, 1) * 1.08;
  canvas.width = 768;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / (span * 1000);
  ctx.fillStyle = '#100b09';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-center.x * 1000, -center.z * 1000);
  const pool = ([x, z]: XY, radius: number, color: string) => {
    const light = ctx.createRadialGradient(x, z, 0, x, z, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  };
  ctx.globalCompositeOperation = 'lighter';
  for (const room of home.rooms) {
    const polygon = room.outline;
    ctx.save();
    let radius = 1900;
    if (polygon && polygon.length > 2) {
      ctx.beginPath();
      for (const [x, z] of polygon) {
        ctx.lineTo(x, z);
      }
      ctx.closePath();
      ctx.fillStyle = '#301907';
      ctx.fill();
      ctx.save();
      ctx.filter = 'blur(10px)';
      ctx.lineWidth = 280;
      ctx.strokeStyle = '#7a3e10';
      ctx.stroke();
      ctx.restore();
      ctx.clip();
      radius = Math.max(1100, ...polygon.map(([x, z]) => Math.hypot(x - room.at[0], z - room.at[1])));
    }
    pool(room.at, radius, '#ad682a');
    ctx.restore();
  }
  for (const item of home.furniture) {
    pool(item.at, Math.max(...item.size) * 0.73, '#865427');
  }
  for (const { ends: [a, b] } of home.windows) {
    pool([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 1050, '#bc671d');
  }
  const map = new T.CanvasTexture(canvas);
  map.channel = 1;
  return map;
};

export const projectLighting = (home: T.Object3D, bounds: T.Box3, map: T.CanvasTexture) => {
  const size = bounds.getSize(new T.Vector3());
  const span = Math.max(size.x, size.z, 1) * 1.08;
  const center = bounds.getCenter(new T.Vector3());
  home.updateWorldMatrix(true, true);
  const inverse = home.matrixWorld.clone().invert();
  const point = new T.Vector3();
  home.traverse((obj) => {
    if (obj instanceof T.Mesh && obj.material.lightMap !== map && obj.material.isMeshStandardMaterial) {
      const positions = obj.geometry.getAttribute('position');
      const uv = new T.BufferAttribute(new Float32Array(positions.count * 2), 2);
      const transform = new T.Matrix4().multiplyMatrices(inverse, obj.matrixWorld);
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(transform);
        uv.setXY(i, 0.5 + (point.x - center.x) / span, 0.5 - (point.z - center.z) / span);
      }
      obj.geometry.setAttribute('uv1', uv);
      obj.material.lightMap = map;
      obj.material.needsUpdate = true;
    }
  });
};
