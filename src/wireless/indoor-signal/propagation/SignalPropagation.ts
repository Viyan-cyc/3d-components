/* eslint-disable no-continue -- Reject non-intersecting samples early in the original numeric loops. */
import * as T from 'three';
import { intersectsHeight, type SignalField } from '../field/SignalField';
import type { PropagationOptions, PropagationStyle, P } from '../types';
import { routes, displace } from './radial';
import { bind } from './occlusion';
const validate = (o: PropagationStyle) => {
  if (
    !Object.values(o).every(Number.isFinite) ||
    o.speed <= 0 ||
    o.period <= 0 ||
    o.size <= 0 ||
    !Number.isInteger(o.density) ||
    o.density < 1
  ) {
    throw new RangeError('Invalid wave style');
  }
  return o;
};
const palette = [0x92db36, 0xb7ea45, 0xffe167, 0xffac66, 0xf76d65, 0xee5862].map((c) => new T.Color(c));
const smooth = T.MathUtils.smoothstep;

/** Pulse particles driven by the host clock. Does not own walls or field. */
export class SignalPropagation extends T.Group {
  private geo = new T.BufferGeometry();
  private pixels = { value: 800 };
  private materials: T.ShaderMaterial[] = [];
  private cleanup: (() => void)[] = [];
  private elapsed = 0;

  private style: PropagationStyle;
  private field: SignalField;
  private invalidate?: () => void;
  private off: () => void;
  private dead = false;
  private paused = false;
  private revision = -1;
  private paths: ReturnType<typeof routes> = [];
  private size = { value: 0.022 };
  private positionData!: T.BufferAttribute;
  private colorData!: T.BufferAttribute;
  private allocate() {
    const { speed, period, density } = this.style;
    const n = (2 + Math.ceil(this.field.range / speed / period)) * density;
    if (n > 2000000) {
      throw new RangeError('Particle budget exceeded');
    }
    if (this.positionData?.count === n) {
      return;
    }
    this.geo.dispose();
    this.positionData = new T.BufferAttribute(new Float32Array(n * 3), 3);
    this.colorData = new T.BufferAttribute(new Float32Array(n * 4), 4);
    this.geo.setAttribute('position', this.positionData).setAttribute('tint', this.colorData);
    this.geo.setDrawRange(0, 0);
  }

  constructor({
    field,
    invalidate,
    height = 1,
    speed = 1.12,
    period = 1.52,
    density = 300,
    size = 0.022,
  }: PropagationOptions) {
    super();
    this.name = 'SignalPropagation';
    this.field = field;
    this.invalidate = invalidate;
    this.style = validate({
      height, speed, period, density, size,
    });
    this.size.value = size;
    this.allocate();
    this.off = field.subscribe(() => invalidate?.());
    for (const back of [true, false]) {
      const mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthFunc: back ? T.GreaterDepth : T.LessEqualDepth,
        uniforms: { pixels: this.pixels, size: this.size },
        vertexShader:
          'uniform float pixels,size;attribute vec4 tint;varying vec4 c;void main(){c=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(size*pixels*projectionMatrix[1][1]/gl_Position.w,2.4,22.);}',
        fragmentShader:
          'varying vec4 c;void main(){vec2 p=gl_PointCoord*2.-1.;float d=length(p);if(d>1.)discard;gl_FragColor=vec4(c.rgb+.12*exp(-6.*dot(p+.25,p+.25)),c.a*(1.-smoothstep(.72,1.,d)));\n#include <colorspace_fragment>\n}',
      });
      const pts = new T.Points(this.geo, mat);
      pts.frustumCulled = false;
      pts.renderOrder = back ? -10 : 10;
      pts.visible = !back;
      this.materials.push(mat);
      this.add(pts);
    }
  }

  /** Depth-only proxies borrow the supplied wall geometry. Pass [] to unbind. */
  bindWalls(meshes: readonly T.Mesh[]) {
    if (this.dead) {
      return;
    }
    this.cleanup.splice(0).forEach((fn) => fn());
    this.children[0].visible = Boolean(meshes.length);
    bind(meshes, this.cleanup);
    this.invalidate?.();
  }

  setOptions(patch: Partial<PropagationStyle>) {
    if (this.dead) {
      return;
    }
    const old = this.style;
    this.style = validate({ ...old, ...patch });
    try {
      this.allocate();
    } catch (e) {
      this.style = old;
      throw e;
    }
    if (old.height !== this.style.height) {
      this.revision = -1;
    }
    this.size.value = this.style.size;
    this.invalidate?.();
  }

  setViewport(heightPx: number) {
    if (Number.isFinite(heightPx) && heightPx > 0) {
      this.pixels.value = heightPx;
    }
  }

  play() {
    if (!this.dead) {
      this.paused = false;
      this.invalidate?.();
    }
  }

  pause() {
    this.paused = true;
  }

  replay(seconds = 0) {
    if (seconds < 0 || !Number.isFinite(seconds)) {
      throw new RangeError('Time');
    }
    this.elapsed = seconds;
    this.play();
  }

  get needsFrame() {
    return !this.dead && this.visible && (!this.paused || this.revision !== this.field.revision);
  }

  tick(dt: number) {
    if (this.dead || !this.visible) {
      return false;
    }
    if (!this.paused && dt >= 0 && Number.isFinite(dt)) {
      this.elapsed += dt;
    }
    if (this.revision !== this.field.revision) {
      this.allocate();
      this.paths = routes(this.field.zones.filter((zone) => intersectsHeight(zone, this.style.height)));
      this.revision = this.field.revision;
    }
    const f = this.field;
    const [x, z] = f.source;
    const c = new T.Color();
    let n = 0;
    for (let j = Math.floor(this.elapsed / this.style.period); j >= 0; j--) {
      const r = (this.elapsed - j * this.style.period) * this.style.speed;
      if (r > f.range) {
        break;
      }
      for (let i = 0; i < this.style.density; i++) {
        const phase = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
        const a = ((i + 0.23 * Math.sin(phase)) * Math.PI) / (this.style.density / 2);
        const d = r + Math.min(0.09, r * 0.04) * Math.sin(phase * 1.37) - (i % 2) * 0.055;
        if (d < 0.09) {
          continue;
        }
        const p: P = [x + d * Math.cos(a), z + d * Math.sin(a)];
        const power = f.sample(...p, this.style.height);
        displace(p, f.source, this.paths);
        if (!f.contains(...p)) {
          continue;
        }
        const age = d / f.range;
        const alpha =
          smooth(d, 0.12, 0.51) * (1 - smooth(age, 0.72, 1)) * (0.16 + 0.82 * power * (1 - 0.48 * age));
        const h = 4.99 * (1 - power);
        const k = Math.floor(h);
        c.copy(palette[k]).lerp(palette[k + 1], h - k);
        this.positionData.setXYZ(
          n,
          p[0],
          this.style.height + 0.02 * Math.cos(phase) * smooth(r, 0, 0.65),
          p[1],
        );
        this.colorData.setXYZW(n++, c.r, c.g, c.b, alpha);
      }
    }
    this.geo.setDrawRange(0, n);
    this.positionData.needsUpdate = true;
    this.colorData.needsUpdate = true;
    return this.needsFrame;
  }

  dispose() {
    if (this.dead) {
      return;
    }
    this.bindWalls([]);
    this.dead = true;
    this.off();
    this.clear();
    this.removeFromParent();
    this.geo.dispose();
    this.materials.forEach((m) => m.dispose());
  }
}
