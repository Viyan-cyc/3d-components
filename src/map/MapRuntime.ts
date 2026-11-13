import maplibregl, { type CustomLayerInterface, type CustomRenderMethodInput } from 'maplibre-gl';
import * as THREE from 'three';

export interface MapRuntimeOptions {
  /** Element receiving an owned absolute-positioned map container. */
  host: HTMLElement;
  /** MapLibre style URL. */
  style: string;
  /** Local metre-frame origin [longitude, latitude], Mercator latitude within ±85. */
  origin: [number, number];
  /** Initial map center. Defaults to origin. */
  center?: [number, number];
  /** Initial zoom. @default 16 */
  zoom?: number;
  /** Initial pitch in degrees. @default 45 */
  pitch?: number;
  /** Initial bearing in degrees. @default 0 */
  bearing?: number;
  /** Canvas pixel ratio, applied once by MapLibre. @default 1 */
  pixelRatio?: number;
  /** Context antialiasing; cannot change without recreation. @default false */
  antialias?: boolean;
  /** Current application animation FPS cap; navigation remains map-owned. @default 60 */
  getMaxFps?: () => number;
  /** Initialization timeout in milliseconds. @default 60000 */
  loadTimeoutMs?: number;
  /** Cancel initialization; after create resolves, use dispose() for teardown. */
  signal?: AbortSignal;
}
export interface MapFrameTarget {
  /** Camera whose matrices will be driven by MapLibre. */
  camera: THREE.PerspectiveCamera;
  /** Draw the external frame, resetting Three GL state before/after rendering. */
  draw: () => void;
}

/** Local right-handed metre frame: X east, Y up, Z south. */
export function localToMercator(origin: [number, number]): THREE.Matrix4 {
  if (origin.length !== 2 || !origin.every(Number.isFinite) || Math.abs(origin[0]) > 180 || Math.abs(origin[1]) > 85)
    throw new Error('Invalid Mercator origin');
  const point = maplibregl.MercatorCoordinate.fromLngLat(origin, 0);
  const s = point.meterInMercatorCoordinateUnits();
  return new THREE.Matrix4().set(s, 0, 0, point.x, 0, 0, s, point.y, 0, s, 0, point.z, 0, 0, 0, 1);
}

/** Optional MapLibre host for a shared-context Three scene. No editor or business dependencies.
 * Map owns the canvas, navigation and frame scheduling. Consumers must use standard
 * depth (logarithmicDepthBuffer=false), autoClear=false and reset GL state per draw.
 * Dispose the consumer's Three resources before disposing this runtime.
 * Import MapLibre CSS once in the application, not in this library.
 * @example
 * ```ts
 * import { MapRuntime } from '@a3d/a3d-components/map';
 * import 'maplibre-gl/dist/maplibre-gl.css';
 * const runtime = await MapRuntime.create({ host, style: styleUrl, origin: [121.5, 31.2] });
 * // Create renderer with runtime.canvas and runtime.context; do not clear shared depth.
 * runtime.setFrameTarget({ camera, draw: () => {
 *   renderer.resetState(); renderer.render(scene, camera); renderer.resetState();
 * } });
 * runtime.requestFrame();
 * // On teardown: renderer.dispose(); runtime.dispose();
 * ```
 */
export class MapRuntime {
  readonly container: HTMLDivElement;
  readonly map: maplibregl.Map;
  readonly basis: THREE.Matrix4;
  private gl?: WebGLRenderingContext | WebGL2RenderingContext;
  private target?: MapFrameTarget;
  private timer?: ReturnType<typeof setTimeout>;
  private disposed = false;
  private readonly mainMatrix = new THREE.Matrix4();
  private readonly options: MapRuntimeOptions;
  private constructor(options: MapRuntimeOptions) {
    this.options = options;
    this.basis = localToMercator(options.origin);
    this.container = document.createElement('div');
    this.container.style.cssText = 'position:absolute;inset:0;';
    options.host.appendChild(this.container);
    try {
      this.map = new maplibregl.Map({ container: this.container, style: options.style,
        center: options.center ?? options.origin, zoom: options.zoom ?? 16,
        pitch: options.pitch ?? 45, bearing: options.bearing ?? 0, maxPitch: 80,
        pixelRatio: options.pixelRatio ?? 1,
        canvasContextAttributes: { antialias: options.antialias ?? false },
      });
    } catch (error) { this.container.remove(); throw error; }
  }
  /** Construct, wait for style, then install the owned shared-depth custom layer. */
  static async create(options: MapRuntimeOptions): Promise<MapRuntime> {
    options.signal?.throwIfAborted();
    const runtime = new MapRuntime(options);
    try { await runtime.initialize(); options.signal?.throwIfAborted(); return runtime; }
    catch (error) { runtime.dispose(); throw error; }
  }
  private async initialize(): Promise<void> {
    const map = this.map;
    await new Promise<void>((resolve, reject) => {
      const signal = this.options.signal;
      const clear = () => { clearTimeout(timeout); map.off('load', ready); map.off('error', fail); signal?.removeEventListener('abort', abort); };
      const abort = () => { clear(); this.dispose(); reject(signal?.reason ?? new DOMException('Map initialization cancelled', 'AbortError')); };
      const ready = () => { clear(); resolve(); };
      const fail = (event: { error: Error }) => { clear(); reject(event.error); };
      const timeout = setTimeout(() => { clear(); reject(new Error('Map initialization timed out')); }, this.options.loadTimeoutMs ?? 60000);
      map.once('load', ready); map.on('error', fail);
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) abort();
    });
    this.options.signal?.throwIfAborted();
    map.setProjection({ type: 'mercator' });
    this.installLayer();
    map.on('style.load', this.installLayer);
    if (!this.gl) throw new Error('Map did not provide a WebGL context');
  }
  private installLayer = (): void => {
    const map = this.map;
    if (this.disposed || map.getLayer('a3d-models')) return;
    map.setProjection({ type: 'mercator' });
    const layer: CustomLayerInterface = {
      id: 'a3d-models', type: 'custom', renderingMode: '3d',
      onAdd: (_map, gl) => { this.gl = gl; },
      render: (_gl, input) => this.render(input),
    };
    map.addLayer(layer);
    this.requestFrame();
  };
  get canvas(): HTMLCanvasElement { return this.map.getCanvas(); }
  get context(): WebGLRenderingContext | WebGL2RenderingContext {
    if (!this.gl || this.disposed) throw new Error('Map runtime is not active');
    return this.gl;
  }
  /** The caller owns the camera and render resources. Passing undefined detaches rendering. */
  setFrameTarget(target?: MapFrameTarget): void {
    if (this.disposed) return;
    this.target = target;
    // Presentation layers may have been installed after initialization.
    if (target) this.map.moveLayer('a3d-models');
    this.requestFrame();
  }
  private render(input: CustomRenderMethodInput): void {
    if (!this.target || this.disposed) return;
    const { camera, draw } = this.target;
    camera.matrixAutoUpdate = false; camera.matrixWorldAutoUpdate = false;
    camera.projectionMatrix.fromArray(input.projectionMatrix);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.matrixWorldInverse.copy(camera.projectionMatrixInverse)
      .multiply(this.mainMatrix.fromArray(input.defaultProjectionData.mainMatrix)).multiply(this.basis);
    camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
    camera.matrix.copy(camera.matrixWorld);
    camera.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale);
    camera.fov = THREE.MathUtils.radToDeg(input.fov);
    draw();
  }
  /** Coalesce application invalidations. Map navigation draws are never throttled here. */
  requestFrame = (): void => {
    if (this.disposed || this.timer !== undefined) return;
    const fps = this.options.getMaxFps?.() ?? 60;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.disposed) this.map.triggerRepaint();
    }, Number.isFinite(fps) && fps > 0 ? 1000 / fps : 0);
  };
  /** MapLibre is the only canvas size/DPR owner. */
  resize = (ratio: number): void => {
    if (this.disposed) return;
    if (!Number.isFinite(ratio) || ratio <= 0) throw new Error('Pixel ratio must be positive');
    if (this.map.getPixelRatio() !== ratio) this.map.setPixelRatio(ratio);
    this.map.resize();
  };
  /** Detach callbacks, cancel redraws and release the owned map/canvas once. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.timer); this.timer = undefined; this.target = undefined;
    this.map.off('style.load', this.installLayer);
    try { this.map.remove(); } finally { this.container.remove(); this.gl = undefined; }
  }
}
