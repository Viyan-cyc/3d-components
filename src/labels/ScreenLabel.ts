import * as THREE from 'three';

export interface ScreenLabelOptions {
  /** Text used when no texture is supplied. @default '' */
  text?: string;
  /** Caller-owned texture; dispose() never releases an external texture. */
  texture?: THREE.Texture;
  /** Display width in CSS pixels, independent of DPR. @default 180 */
  widthPx?: number;
  /** Display height in CSS pixels. @default 48 */
  heightPx?: number;
  /** Whether scene geometry can occlude the label. @default true */
  depthTest?: boolean;
  /** Sprite anchor, normalized X/Y. @default [0.5, 0] */
  anchor?: [number, number];
}

function makeTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 720; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.fillStyle = '#243445'; ctx.fillRect(0, 0, 720, 192);
  ctx.font = '96px sans-serif';
  const size = Math.min(96, 96 * 648 / Math.max(ctx.measureText(text).width, 1));
  ctx.font = `${size}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
  ctx.fillText(text, 360, 96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Fixed CSS-pixel label for perspective, orthographic and shared map cameras.
 * Call dispose() when used independently. When handed to an engine resource owner,
 * let that owner release the material/texture instead; do not release twice.
 * @example
 * ```ts
 * import { ScreenLabel } from '@a3d/a3d-components/labels';
 * const label = new ScreenLabel({ text: '机房', widthPx: 180 });
 * scene.add(label);
 * // On removal, when not managed by an engine:
 * label.dispose();
 * ```
 */
export class ScreenLabel extends THREE.Sprite {
  private ownedTexture?: THREE.Texture;
  private released = false;
  private widthPx = 180;
  private heightPx = 48;
  constructor(options: ScreenLabelOptions = {}) {
    super();
    // Sprite's default material is per-instance and is replaced below.
    this.material.dispose();
    if (options.anchor && (!options.anchor.every(Number.isFinite) || options.anchor.length !== 2))
      throw new Error('Label anchor must contain two finite numbers');
  const width = options.widthPx ?? 180;
  const height = options.heightPx ?? 48;
  if (![width, height].every(value => Number.isFinite(value) && value > 0 && value <= 2048)) {
    throw new Error('Label pixel dimensions must be finite and within (0, 2048]');
  }
  this.widthPx = width; this.heightPx = height;
  const label = this;
  const ownsTexture = !options.texture;
  const texture = options.texture ?? makeTexture(options.text ?? '');
  label.material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true, depthWrite: false, depthTest: options.depthTest ?? true,
    sizeAttenuation: true,
  });
  label.center.set(...(options.anchor ?? [0.5, 0]));
  this.ownedTexture = ownsTexture ? texture : undefined;
  // Local sprite bounds do not describe a fixed-pixel label at every zoom.
  label.frustumCulled = false;
  const clip = new THREE.Vector4();
  const center = new THREE.Vector3(), parentScale = new THREE.Vector3();
  label.onBeforeRender = (renderer, _scene, camera) => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    label.getWorldPosition(center);
    clip.set(center.x, center.y, center.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    const px = Math.abs(camera.projectionMatrix.elements[0]!);
    const py = Math.abs(camera.projectionMatrix.elements[5]!);
    if (clip.w <= 0 || !Number.isFinite(clip.w) || px <= 0 || py <= 0) return;
    if (label.parent) label.parent.getWorldScale(parentScale); else parentScale.set(1, 1, 1);
    label.scale.set(label.widthPx * 2 * clip.w / (rect.width * px * Math.max(Math.abs(parentScale.x), 1e-8)),
      label.heightPx * 2 * clip.w / (rect.height * py * Math.max(Math.abs(parentScale.y), 1e-8)), 1);
    label.updateMatrixWorld(true);
  };
  }
  /** Copy configuration with an independent material; external textures remain borrowed. */
  override copy(source: this, recursive = true): this {
    if (source === this) return this;
    if (!(source instanceof ScreenLabel) || source.released || this.released)
      throw new Error('ScreenLabel.copy requires live ScreenLabel instances');
    const material = source.material.clone();
    const owned = source.ownedTexture && source.material.map === source.ownedTexture
      ? source.ownedTexture.clone() : undefined;
    if (owned) { owned.needsUpdate = true; material.map = owned; }
    const oldMaterial = this.material, oldTexture = this.ownedTexture;
    super.copy(source, recursive);
    this.material = material; this.ownedTexture = owned;
    this.widthPx = source.widthPx; this.heightPx = source.heightPx;
    oldMaterial.dispose(); oldTexture?.dispose();
    return this;
  }
  /** Detach and release this label's material and internally generated texture, once. */
  dispose(): void {
    if (this.released) return;
    this.released = true;
    this.removeFromParent();
    this.onBeforeRender = () => {};
    this.material.dispose();
    this.ownedTexture?.dispose();
  }
}

/** Factory equivalent of new ScreenLabel(options). */
export function createScreenLabel(options: ScreenLabelOptions = {}): ScreenLabel {
  return new ScreenLabel(options);
}
