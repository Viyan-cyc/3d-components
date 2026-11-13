/**
 * Html — Overlay HTML element positioned in 3D space for Three.js.
 *
 * Renders a DOM element that tracks a 3D position in the scene,
 * projecting it to screen coordinates each frame. Supports two
 * positioning strategies:
 *
 * - **2D projection mode** (default): Projects the 3D world position
 *   to screen pixels via `Vector3.project(camera)`, then positions
 *   the DOM element with `translate3d`. Optionally scales by distance
 *   (`distanceFactor`) for a perspective feel.
 *
 * - **CSS3D transform mode** (`transform: true`): Constructs full
 *   `matrix3d` CSS transforms from the Three.js camera and object
 *   matrices, achieving true 3D perspective on the HTML layer —
 *   similar to CSS3DRenderer but integrated into the normal render
 *   loop without a separate renderer.
 *
 * Vanilla Three.js implementation, no React dependencies.
 *
 * @module core/Html
 */

import * as THREE from 'three';
import type { ComponentOptions, IDisposable, IUpdatable } from '../types';

// ────────────────────────────── Constants ──────────────────────────────────

const DEGREES_IN_HALF_CIRCLE = 180;
const DEG_TO_RAD_FACTOR = Math.PI / DEGREES_IN_HALF_CIRCLE;
const EPSILON_THRESHOLD = 1e-10;
const MATRIX_SIZE = 16;
const LAST_MATRIX_INDEX = 15;
const DEFAULT_Z_INDEX_MAX = 16777271;
const DEFAULT_EPS = 0.001;
const DISTANCE_FACTOR_DIVISOR = 400;
const DEFAULT_DISTANCE_FACTOR_NUM = 10;

// ────────────────────────────── Shared Vectors ──────────────────────────────

const tmpV1 = /* @__PURE__ */ new THREE.Vector3();
const tmpV2 = /* @__PURE__ */ new THREE.Vector3();
const tmpV3 = /* @__PURE__ */ new THREE.Vector3();
const tmpV4 = /* @__PURE__ */ new THREE.Vector2();

// ────────────────────────────── Helper Functions ────────────────────────────

const defaultCalculatePosition = (
  object: THREE.Object3D,
  camera: THREE.Camera,
  width: number,
  height: number,
): [number, number] => {
  const objectPos = tmpV1.setFromMatrixPosition(object.matrixWorld);
  objectPos.project(camera);
  const widthHalf = width / 2;
  const heightHalf = height / 2;
  return [
    objectPos.x * widthHalf + widthHalf,
    -(objectPos.y * heightHalf) + heightHalf,
  ];
};

const isObjectBehindCamera = (object: THREE.Object3D, camera: THREE.Camera): boolean => {
  const objectPos = tmpV1.setFromMatrixPosition(object.matrixWorld);
  const cameraPos = tmpV2.setFromMatrixPosition(camera.matrixWorld);
  const deltaCamObj = objectPos.sub(cameraPos);
  const camDir = camera.getWorldDirection(tmpV3);
  return deltaCamObj.angleTo(camDir) > Math.PI / 2;
};

const isObjectVisible = (
  object: THREE.Object3D,
  camera: THREE.Camera,
  raycaster: THREE.Raycaster,
  occlude: THREE.Object3D[],
): boolean => {
  const elPos = tmpV1.setFromMatrixPosition(object.matrixWorld);
  const screenPos = elPos.clone();
  screenPos.project(camera);
  tmpV4.set(screenPos.x, screenPos.y);
  raycaster.setFromCamera(tmpV4, camera);
  const intersects = raycaster.intersectObjects(occlude, true);
  if (intersects.length) {
    const intersectionDistance = intersects[0].distance;
    const pointDistance = elPos.distanceTo(raycaster.ray.origin);
    return pointDistance < intersectionDistance;
  }
  return true;
};

const objectScale = (object: THREE.Object3D, camera: THREE.Camera): number => {
  if (camera instanceof THREE.OrthographicCamera) {
    return camera.zoom;
  } else if (camera instanceof THREE.PerspectiveCamera) {
    const objectPos = tmpV1.setFromMatrixPosition(object.matrixWorld);
    const cameraPos = tmpV2.setFromMatrixPosition(camera.matrixWorld);
    const vFOV = camera.fov * DEG_TO_RAD_FACTOR;
    const dist = objectPos.distanceTo(cameraPos);
    const scaleFOV = 2 * Math.tan(vFOV / 2) * dist;
    return 1 / scaleFOV;
  }
  return 1;
};

const objectZIndex = (
  object: THREE.Object3D,
  camera: THREE.Camera,
  zIndexRange: [number, number],
): number | undefined => {
  if (
    camera instanceof THREE.PerspectiveCamera ||
    camera instanceof THREE.OrthographicCamera
  ) {
    const objectPos = tmpV1.setFromMatrixPosition(object.matrixWorld);
    const cameraPos = tmpV2.setFromMatrixPosition(camera.matrixWorld);
    const dist = objectPos.distanceTo(cameraPos);
    const A = (zIndexRange[1] - zIndexRange[0]) / (camera.far - camera.near);
    const B = zIndexRange[1] - A * camera.far;
    return Math.round(A * dist + B);
  }
  return undefined;
};

const epsilon = (value: number): number => {
  if (Math.abs(value) < EPSILON_THRESHOLD) {
    return 0;
  }
  return value;
};

const getCSSMatrix = (
  matrix: THREE.Matrix4,
  multipliers: number[],
  prepend = '',
): string => {
  let matrix3d = 'matrix3d(';
  for (let i = 0; i < MATRIX_SIZE; i++) {
    const separator = i === LAST_MATRIX_INDEX ? ')' : ',';
    matrix3d += epsilon(multipliers[i] * matrix.elements[i]) + separator;
  }
  return prepend + matrix3d;
};

const CAMERA_MULTIPLIERS = [1, -1, 1, 1, 1, -1, 1, 1, 1, -1, 1, 1, 1, -1, 1, 1];

const getCameraCSSMatrix = (matrix: THREE.Matrix4): string =>
  getCSSMatrix(matrix, CAMERA_MULTIPLIERS);

const getObjectCSSMatrix = (matrix: THREE.Matrix4, factor: number): string => {
  const f = factor;
  const multipliers = [
    1 / f, 1 / f, 1 / f, 1,
    -1 / f, -1 / f, -1 / f, -1,
    1 / f, 1 / f, 1 / f, 1,
    1, 1, 1, 1,
  ];
  return getCSSMatrix(matrix, multipliers, 'translate(-50%,-50%)');
};

// ────────────────────────────── Occlusion Shaders ───────────────────────────

const OCCLUDE_VERTEX_SHADER = /* glsl */ `
  #include <common>

  void main() {
    vec2 center = vec2(0., 1.);
    float rotation = 0.0;
    float size = 0.03;

    vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec2 scale;
    scale.x = length(vec3(modelMatrix[0].x, modelMatrix[0].y, modelMatrix[0].z));
    scale.y = length(vec3(modelMatrix[1].x, modelMatrix[1].y, modelMatrix[1].z));

    bool isPerspective = isPerspectiveMatrix(projectionMatrix);
    if (isPerspective) scale *= -mvPosition.z;

    vec2 alignedPosition = (position.xy - (center - vec2(0.5))) * scale * size;
    vec2 rotatedPosition;
    rotatedPosition.x = cos(rotation) * alignedPosition.x - sin(rotation) * alignedPosition.y;
    rotatedPosition.y = sin(rotation) * alignedPosition.x + cos(rotation) * alignedPosition.y;
    mvPosition.xy += rotatedPosition;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const OCCLUDE_FRAGMENT_SHADER = /* glsl */ `
  void main() {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
  }
`;

// ────────────────────────────── Public Types ────────────────────────────────

/** CSS `pointer-events` property values. */
export type PointerEventsValue =
  | 'auto' | 'none' | 'visiblePainted' | 'visibleFill'
  | 'visibleStroke' | 'visible' | 'painted' | 'fill'
  | 'stroke' | 'all' | 'inherit';

/** Occlusion mode. */
export type OccludeMode = boolean | 'raycast' | 'blending' | THREE.Object3D[];

type CalculatePositionFn = (
  object: THREE.Object3D,
  camera: THREE.Camera,
  width: number,
  height: number,
) => [number, number];

/**
 * Options for constructing an {@link Html} component.
 */
export interface HtmlOptions extends ComponentOptions {

  /** 要挂到场景的 DOM 元素；省略时按 `as` 新建 div。 */
  el?: HTMLElement;

  /** 新建元素使用的标签名（仅 `el` 未提供时生效）。 @default 'div' */
  as?: string;

  /** DOM 挂载目标容器；省略时挂到画布父元素。 @default null（画布父元素） */
  portal?: HTMLElement;

  /** 为 true 时插到 `portal` 的首个子节点之前（默认追加到末尾）。 @default false */
  prepend?: boolean;

  /** 为 true 时元素以 50% 平移居中于投影点。 @default false */
  center?: boolean;

  /** 为 true 时铺满画布全屏（忽略 3D 投影定位）。 @default false */
  fullscreen?: boolean;

  /** 射线求交的 epsilon 容差。 @default 0.001 */
  eps?: number;

  /** 缩放系数：按相机距离缩放元素（模拟 3D 深度感）；省略则恒定 1:1 像素尺寸。 */
  distanceFactor?: number;

  /** 为 true 时按 sprite 方式渲染（始终面向相机）。 @default false */
  sprite?: boolean;

  /** 为 true 时用 CSS3D 变换（缩放/旋转随场景），否则仅 2D 投影定位。 @default false */
  transform?: boolean;

  /** 元素 zIndex 范围 `[far, near]`，按深度插值。 @default [16777271, 0] */
  zIndexRange?: [number, number];

  /** 自定义投影函数 `(object, camera, width, height) => [x, y]`。 @default 内置投影 */
  calculatePosition?: CalculatePositionFn;

  /** 包裹容器的 CSS 类名。 */
  wrapperClass?: string;

  /** 元素 CSS `pointer-events`。 @default 'auto' */
  pointerEvents?: PointerEventsValue;

  /** 元素内联样式（对象或 CSS 字符串）。 */
  style?: Partial<CSSStyleDeclaration> | string;

  /** 元素 CSS 类名。 */
  className?: string;

  /** 遮挡模式：`true`=blending、`'raycast'`=射线遮挡、`'blending'`=混合、传 Object3D[] 指定遮挡体。 @default false */
  occlude?: OccludeMode;

  /** 遮挡状态变化回调（`hidden`=被遮挡）。 */
  onOcclude?: (hidden: boolean) => void;

  /** 自定义遮挡检测几何体（`'raycast'` 模式用；省略用 1x1 代理面）。 */
  occludeGeometry?: THREE.BufferGeometry;

  /** 遮挡代理面的材质。 */
  occludeMaterial?: THREE.Material;

  /** 遮挡代理面是否投射阴影。 @default false */
  castShadow?: boolean;

  /** 遮挡代理面是否接收阴影。 @default false */
  receiveShadow?: boolean;
}

// ────────────────────────────── Html Component ──────────────────────────────

/**
 * Html — Overlay HTML element positioned in 3D space.
 *
 * 把任意 DOM 元素钉在 3D 场景中的物体上：随相机投影定位，支持
 * CSS3D 变换（`transform`）、距离缩放（`distanceFactor`）、遮挡检测（`occlude`）。
 * 常用于 3D 标注、信息卡片、跟随面板。
 *
 * @extends THREE.Group
 * Implements {@link IUpdatable} and {@link IDisposable}.
 *
 * @example
 * ```ts
 * import * as THREE from 'three';
 * import { Html } from '@a3d/a3d-components/core';
 *
 * const label = new Html({
 *   center: true,
 *   distanceFactor: 8,            // 随距离缩放
 *   occlude: 'raycast',           // 被几何体挡住时隐藏
 *   style: { background: '#fff', padding: '8px', borderRadius: '4px' },
 * });
 * label.element.innerHTML = '<strong>1 号风机</strong><br/>转速 12.3 rpm';
 * label.position.copy(turbine.position);
 * scene.add(label);
 *
 * // 每帧：label.update() 需在 render 前调用（传入 camera/renderer 走精确遮挡）
 * function frame() {
 *   label.update(0, camera, renderer);
 *   renderer.render(scene, camera);
 *   requestAnimationFrame(frame);
 * }
 * ```
 */
export class Html extends THREE.Group implements IUpdatable, IDisposable {
  private _el: HTMLElement;

  // The user-content div — always holds the actual HTML the user set.
  //  When switching modes we restructure _el's wrapper hierarchy but
  //  always keep the same _contentRef so user content is never lost.
  private _contentRef: HTMLDivElement;
  private _transformOuterRef: HTMLDivElement | null = null;
  private _transformInnerRef: HTMLDivElement | null = null;

  private _portal!: HTMLElement | null;
  private _prepend!: boolean;
  private _isMounted = false;

  private _center!: boolean;
  private _fullscreen!: boolean;
  private _eps!: number;
  private _distanceFactor: number | undefined;
  private _sprite!: boolean;
  private _transform!: boolean;
  private _zIndexRange!: [number, number];
  private _calculatePosition!: CalculatePositionFn;

  private _wrapperClass: string | undefined;
  private _pointerEvents!: PointerEventsValue;
  private _style: Partial<CSSStyleDeclaration> | string | undefined;
  private _className: string | undefined;

  private _occlude!: OccludeMode;
  private _onOcclude: ((hidden: boolean) => void) | undefined;
  private _isRayCastOcclusion!: boolean;
  private _occlusionMesh: THREE.Mesh | null = null;
  private _isMeshSizeSet = false;

  private _oldZoom = 0;
  private _oldPosition: [number, number] = [0, 0];
  private _visible = true;
  private _dirty = true;
  private _raycaster = new THREE.Raycaster();

  private _canvas: HTMLCanvasElement | null = null;

  constructor(options: HtmlOptions = {}) {
    super();
    this._applyBaseOptions(options);
    this._el = options.el ?? document.createElement(options.as ?? 'div');
    this._contentRef = Html.extractContent(this._el);
    this._initFromOptions(options);
  }

  /** Apply base ComponentOptions (name, visible, userData). */
  private _applyBaseOptions(options: HtmlOptions): void {
    if (options.name) {
      this.name = options.name;
    }
    if (options.visible !== undefined) {
      this.visible = options.visible;
    }
    if (options.userData) {
      this.userData = { ...options.userData };
    }
  }

  /** Initialize all fields and occlusion from options. */
  private _initFromOptions(options: HtmlOptions): void {
    this._portal = options.portal ?? null;
    this._prepend = options.prepend ?? false;
    this._center = options.center ?? false;
    this._fullscreen = options.fullscreen ?? false;
    this._eps = options.eps ?? DEFAULT_EPS;
    this._distanceFactor = options.distanceFactor;
    this._sprite = options.sprite ?? false;
    this._transform = options.transform ?? false;
    this._zIndexRange = options.zIndexRange ?? [DEFAULT_Z_INDEX_MAX, 0] as [number, number];
    this._calculatePosition = options.calculatePosition ?? defaultCalculatePosition;
    this._wrapperClass = options.wrapperClass;
    this._pointerEvents = options.pointerEvents ?? 'auto';
    this._style = options.style;
    this._className = options.className;
    this._occlude = options.occlude ?? false;
    this._onOcclude = options.onOcclude;
    this._isRayCastOcclusion = this._computeIsRayCastOcclusion(this._occlude);
    this._initOcclusionMesh({
      occlude: this._occlude,
      occludeGeometry: options.occludeGeometry,
      occludeMaterial: options.occludeMaterial,
      transform: this._transform,
      castShadow: options.castShadow ?? false,
      receiveShadow: options.receiveShadow ?? false,
    });
  }

  /** Extract existing child nodes into a new content div. */
  private static extractContent(el: HTMLElement): HTMLDivElement {
    const contentRef = document.createElement('div');
    while (el.firstChild) {
      contentRef.appendChild(el.firstChild);
    }
    return contentRef;
  }

  /** Initialize the occlusion mesh if needed. */
  private _initOcclusionMesh(opts: {
    occlude: OccludeMode;
    occludeGeometry?: THREE.BufferGeometry;
    occludeMaterial?: THREE.Material;
    transform: boolean;
    castShadow: boolean;
    receiveShadow: boolean;
  }): void {
    if (opts.occlude && !this._isRayCastOcclusion && opts.occlude !== 'blending') {
      const geometry = opts.occludeGeometry ?? new THREE.PlaneGeometry();
      const material =
        opts.occludeMaterial ??
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          vertexShader: opts.transform ? undefined : OCCLUDE_VERTEX_SHADER,
          fragmentShader: OCCLUDE_FRAGMENT_SHADER,
        });
      this._occlusionMesh = new THREE.Mesh(geometry, material);
      this._occlusionMesh.castShadow = opts.castShadow;
      this._occlusionMesh.receiveShadow = opts.receiveShadow;
      this.add(this._occlusionMesh);
    }
  }

  /** The underlying DOM element (root wrapper). */
  get element(): HTMLElement {
    return this._el;
  }

  /** The user-content div — always holds the actual HTML content. */
  get contentElement(): HTMLDivElement {
    return this._contentRef;
  }

  /** The transform outer wrapper div (only in transform mode). */
  get transformOuter(): HTMLDivElement | null {
    return this._transformOuterRef;
  }

  /** The transform inner wrapper div (only in transform mode). */
  get transformInner(): HTMLDivElement | null {
    return this._transformInnerRef;
  }

  /** The occlusion mesh (if created). */
  get occlusionMesh(): THREE.Mesh | null {
    return this._occlusionMesh;
  }

  /**
   * Mount the HTML element into the DOM.
   * Called automatically on the first `update()`.
   */
  mount(renderer: THREE.WebGLRenderer): void {
    if (this._isMounted) {
      return;
    }

    const canvas = renderer.domElement;
    this._canvas = canvas;

    const target = this._portal ?? (canvas.parentNode as HTMLElement);
    if (!target) {
      return;
    }

    if (this._occlude === 'blending') {
      canvas.style.zIndex = `${Math.floor(this._zIndexRange[0] / 2)}`;
      canvas.style.position = 'absolute';
      canvas.style.pointerEvents = 'none';
    }

    this._applyElStyle();
    if (this._wrapperClass) {
      this._el.className = this._wrapperClass;
    }
    this._buildContent();

    if (this._prepend) {
      target.prepend(this._el);
    } else {
      target.appendChild(this._el);
    }

    this._isMounted = true;
  }

  /**
   * Per-frame update — call from your render loop.
   */
  update(_delta: number, camera?: THREE.Camera, renderer?: THREE.WebGLRenderer): void {
    if (!camera || !renderer) {
      return;
    }
    if (!this._isMounted) {
      this.mount(renderer);
    }

    const size = renderer.getSize(tmpV4);
    const width = size.x;
    const height = size.y;

    camera.updateMatrixWorld();
    this.updateWorldMatrix(true, false);

    const vec = this._transform
      ? this._oldPosition
      : this._calculatePosition(this, camera, width, height);

    const cameraZoom = this._resolveCameraZoom(camera);

    if (
      this._dirty ||
      this._transform ||
      Math.abs(this._oldZoom - cameraZoom) > this._eps ||
      Math.abs(this._oldPosition[0] - vec[0]) > this._eps ||
      Math.abs(this._oldPosition[1] - vec[1]) > this._eps
    ) {
      this._updateVisibility(camera, vec, cameraZoom);
    }

    this._updateOcclusionMeshSize(camera);
  }

  /** Resolve zoom from camera type without nested ternary. */
  private _resolveCameraZoom(camera: THREE.Camera): number {
    if (camera instanceof THREE.OrthographicCamera) {
      return camera.zoom;
    }
    if (camera instanceof THREE.PerspectiveCamera) {
      return camera.zoom;
    }
    return 1;
  }

  /** Update visibility, z-index, and position when dirty. */
  private _updateVisibility(
    camera: THREE.Camera,
    vec: [number, number],
    cameraZoom: number,
  ): void {
    this._dirty = false;

    const isBehindCamera = isObjectBehindCamera(this, camera);

    let raytraceTarget: THREE.Object3D[] | false = false;
    if (this._isRayCastOcclusion) {
      if (Array.isArray(this._occlude)) {
        raytraceTarget = this._occlude;
      } else if (this._occlude !== 'blending') {
        const root = this.parent;
        raytraceTarget = root ? [root] : [];
      }
    }

    const previouslyVisible = this._visible;
    if (raytraceTarget) {
      const isVisible = isObjectVisible(this, camera, this._raycaster, raytraceTarget);
      this._visible = isVisible && !isBehindCamera;
    } else {
      this._visible = !isBehindCamera;
    }

    if (previouslyVisible !== this._visible) {
      if (this._onOcclude) {
        this._onOcclude(!this._visible);
      } else {
        this._el.style.display = this._visible ? 'block' : 'none';
      }
    }

    const zRange = this._resolveZRange();
    const zIndex = objectZIndex(this, camera, zRange);
    if (zIndex !== undefined) {
      this._el.style.zIndex = `${zIndex}`;
    }

    if (this._transform) {
      this._updateTransformMode(camera, vec[0], vec[1]);
    } else {
      this._updateProjectionMode(camera, vec);
    }

    this._oldPosition = [vec[0], vec[1]];
    this._oldZoom = cameraZoom;
  }

  /** Resolve z-index range without nested ternary. */
  private _resolveZRange(): [number, number] {
    const halfRange = Math.floor(this._zIndexRange[0] / 2);
    if (!this._occlude) {
      return this._zIndexRange;
    }
    if (this._isRayCastOcclusion) {
      return [this._zIndexRange[0], halfRange];
    }
    return [halfRange - 1, 0];
  }

  /** Rebuild DOM content structure (e.g. after changing innerHTML on contentElement). */
  refreshContent(): void {
    this._buildContent();
    this._isMeshSizeSet = false;
  }

  /** Switch CSS3D transform / 2D projection mode at runtime. */
  setTransform(enabled: boolean): this {
    if (this._transform === enabled) {
      return this;
    }
    this._transform = enabled;
    this._dirty = true;
    if (this._isMounted) {
      this._applyElStyle();
      this._buildContent();
    }
    return this;
  }

  /** Toggle billboard (always-face-camera) at runtime. */
  setSprite(enabled: boolean): this {
    this._sprite = enabled;
    this._dirty = true;
    return this;
  }

  /** Toggle centering at runtime. */
  setCenter(enabled: boolean): this {
    this._center = enabled;
    this._dirty = true;
    if (this._isMounted) {
      this._buildContent();
    }
    return this;
  }

  /** Change occlusion mode at runtime. */
  setOcclude(mode: OccludeMode): this {
    this._occlude = mode;
    this._isRayCastOcclusion = this._computeIsRayCastOcclusion(mode);
    this._dirty = true;
    if (this._canvas) {
      if (mode === 'blending') {
        this._canvas.style.zIndex = `${Math.floor(this._zIndexRange[0] / 2)}`;
        this._canvas.style.position = 'absolute';
        this._canvas.style.pointerEvents = 'none';
      } else {
        this._canvas.style.zIndex = '';
        this._canvas.style.position = '';
        this._canvas.style.pointerEvents = '';
      }
    }
    return this;
  }

  /** Set distance factor. Marks dirty for next update. */
  setDistanceFactor(factor: number): this {
    this._distanceFactor = factor;
    this._dirty = true;
    return this;
  }

  setWrapperClass(className: string): this {
    this._wrapperClass = className;
    this._el.className = className;
    return this;
  }

  setClassName(className: string): this {
    this._className = className;
    this._contentRef.className = className;
    return this;
  }

  setStyle(style: Partial<CSSStyleDeclaration> | string): this {
    this._style = style;
    if (typeof style === 'string') {
      this._contentRef.style.cssText = style;
    } else {
      Object.assign(this._contentRef.style, style);
    }
    return this;
  }

  dispose(): void {
    void this._style;
    if (this._el.parentNode) {
      this._el.parentNode.removeChild(this._el);
    }
    this._isMounted = false;

    if (this._canvas) {
      this._canvas.style.zIndex = '';
      this._canvas.style.position = '';
      this._canvas.style.pointerEvents = '';
      this._canvas = null;
    }

    this._disposeMesh(this._occlusionMesh);

    this.traverse((child) => {
      if (child instanceof THREE.Mesh && child !== this._occlusionMesh) {
        this._disposeMesh(child);
      }
    });

    this.clear();
    if (this.parent) {
      this.parent.remove(this);
    }
  }

  /** Dispose a mesh's geometry and material(s). */
  private _disposeMesh(mesh: THREE.Mesh | null): void {
    if (!mesh) {
      return;
    }
    mesh.geometry?.dispose();
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((m) => m.dispose());
    } else {
      mesh.material?.dispose();
    }
  }

  // ────────────────────────────── Private Methods ──────────────────────────

  private _computeIsRayCastOcclusion(occlude: OccludeMode): boolean {
    if (!occlude || occlude === 'blending') {
      return false;
    }
    if (Array.isArray(occlude)) {
      return true;
    }
    return occlude === 'raycast';
  }

  /** Apply the root _el style based on current mode. */
  private _applyElStyle(): void {
    if (this._transform) {
      this._el.style.cssText =
        'position:absolute;top:0;left:0;pointer-events:none;overflow:hidden;';
    } else {
      this._el.style.cssText =
        'position:absolute;top:0;left:0;transform:translate3d(0px,0px,0);transform-origin:0 0;';
    }
    if (this._wrapperClass) {
      this._el.className = this._wrapperClass;
    }
  }

  /**
   * Build the DOM content structure.
   *
   * Key invariant: `_contentRef` always holds the user's HTML content.
   * When switching modes we only change the wrapper hierarchy around it,
   * never touching _contentRef's children.
   */
  private _buildContent(): void {
    // allow content to flow naturally
    this._contentRef.style.position = 'relative';

    if (this._className) {
      this._contentRef.className = this._className;
    }
    // Only apply _style if it hasn't been manually set by user via setStyle()
    // (setStyle writes directly, so we respect that)

    if (this._transform) {
      this._buildTransformContent();
    } else {
      this._buildNonTransformContent();
    }
  }

  /** Build DOM for transform mode: _el -> outerRef -> innerRef -> _contentRef. */
  private _buildTransformContent(): void {
    if (!this._transformOuterRef) {
      this._transformOuterRef = document.createElement('div');
      this._transformInnerRef = document.createElement('div');
    }

    const outerRef = this._transformOuterRef;
    const innerRef = this._transformInnerRef;

    outerRef.style.cssText =
      'position:absolute;top:0;left:0;width:100%;height:100%;'
      + 'transform-style:preserve-3d;pointer-events:none;';
    innerRef.style.cssText = `position:absolute;pointer-events:${this._pointerEvents};`;

    // Assemble: outer -> inner -> contentRef
    innerRef.innerHTML = '';
    innerRef.appendChild(this._contentRef);
    outerRef.innerHTML = '';
    outerRef.appendChild(innerRef);

    this._el.innerHTML = '';
    this._el.appendChild(outerRef);
  }

  /** Build DOM for non-transform mode: _el -> _contentRef. */
  private _buildNonTransformContent(): void {
    let contentCss = 'position:absolute;';
    if (this._center) {
      contentCss += 'transform:translate3d(-50%,-50%,0);';
    }
    if (this._fullscreen) {
      contentCss += 'top:-50%;left:-50%;width:100%;height:100%;';
    }
    this._contentRef.style.cssText = contentCss;

    this._el.innerHTML = '';
    this._el.appendChild(this._contentRef);
  }

  private _updateTransformMode(
    camera: THREE.Camera,
    width: number,
    height: number,
  ): void {
    const widthHalf = width / 2;
    const heightHalf = height / 2;
    const fov = camera.projectionMatrix.elements[5] * heightHalf;

    const isOrthographic = camera instanceof THREE.OrthographicCamera;
    const cameraMatrix = getCameraCSSMatrix(camera.matrixWorldInverse);

    const cameraTransform = this._buildCameraTransform(camera, fov, isOrthographic);
    const matrix = this._computeSpriteMatrix(camera);

    this._el.style.width = `${width}px`;
    this._el.style.height = `${height}px`;
    this._el.style.perspective = isOrthographic ? '' : `${fov}px`;

    if (this._transformOuterRef && this._transformInnerRef) {
      this._transformOuterRef.style.transform =
        `${cameraTransform}${cameraMatrix}translate(${widthHalf}px,${heightHalf}px)`;
      const factor = 1 / ((this._distanceFactor ?? DEFAULT_DISTANCE_FACTOR_NUM) / DISTANCE_FACTOR_DIVISOR);
      this._transformInnerRef.style.transform = getObjectCSSMatrix(matrix, factor);
    }
  }

  /** Build the camera CSS transform string. */
  private _buildCameraTransform(
    camera: THREE.Camera,
    fov: number,
    isOrthographic: boolean,
  ): string {
    if (isOrthographic) {
      const ortho = camera as THREE.OrthographicCamera;
      const tx = epsilon(-(ortho.right + ortho.left) / 2);
      const ty = epsilon((ortho.top + ortho.bottom) / 2);
      return `scale(${fov})translate(${tx}px,${ty}px)`;
    }
    return `translateZ(${fov}px)`;
  }

  /** Compute the world matrix, adjusted for sprite mode if needed. */
  private _computeSpriteMatrix(camera: THREE.Camera): THREE.Matrix4 {
    let matrix = this.matrixWorld;
    if (this._sprite) {
      matrix = camera.matrixWorldInverse.clone()
        .transpose()
        .copyPosition(matrix)
        .scale(this.scale);
      matrix.elements[3] = 0;
      matrix.elements[7] = 0;
      matrix.elements[11] = 0;
      matrix.elements[15] = 1;
    }
    return matrix;
  }

  private _updateProjectionMode(
    camera: THREE.Camera,
    vec: [number, number],
  ): void {
    const scale =
      this._distanceFactor === undefined
        ? 1
        : objectScale(this, camera) * this._distanceFactor;
    this._el.style.transform = `translate3d(${vec[0]}px,${vec[1]}px,0) scale(${scale})`;
  }

  private _updateOcclusionMeshSize(camera: THREE.Camera): void {
    if (!this._occlusionMesh || this._isRayCastOcclusion || this._isMeshSizeSet) {
      return;
    }

    // Always use _contentRef for dimensions — it holds the actual user content
    if (this._transform) {
      this._updateTransformOcclusionSize(camera);
    } else {
      this._updateNonTransformOcclusionSize(camera);
    }
  }

  /** Update occlusion mesh size in transform mode. */
  private _updateTransformOcclusionSize(camera: THREE.Camera): void {
    if (!this._contentRef.clientWidth || !this._contentRef.clientHeight) {
      return;
    }
    const isOrthographic = camera instanceof THREE.OrthographicCamera;

    if (isOrthographic) {
      const s = this.scale;
      if (s.x === s.y && s.y === s.z) {
        this._occlusionMesh.scale.setScalar(1 / s.x);
      } else {
        this._occlusionMesh.scale.set(1 / s.x, 1 / s.y, 1 / s.z);
      }
    } else {
      const ratio = (this._distanceFactor ?? DEFAULT_DISTANCE_FACTOR_NUM) / DISTANCE_FACTOR_DIVISOR;
      const w = this._contentRef.clientWidth * ratio;
      const h = this._contentRef.clientHeight * ratio;
      this._occlusionMesh.scale.set(w, h, 1);
    }

    this._isMeshSizeSet = true;
  }

  /** Update occlusion mesh size in non-transform mode. */
  private _updateNonTransformOcclusionSize(camera: THREE.Camera): void {
    if (!this._contentRef.clientWidth || !this._contentRef.clientHeight) {
      return;
    }

    const factor = this._computeOcclusionFactor(camera);
    const ratio = 1 / factor;
    const w = this._contentRef.clientWidth * ratio;
    const h = this._contentRef.clientHeight * ratio;
    this._occlusionMesh.scale.set(w, h, 1);

    this._isMeshSizeSet = true;
    this._occlusionMesh.lookAt(camera.position);
  }

  /** Compute the occlusion scale factor based on camera type. */
  private _computeOcclusionFactor(camera: THREE.Camera): number {
    if (camera instanceof THREE.PerspectiveCamera) {
      const cameraPos = tmpV1.setFromMatrixPosition(camera.matrixWorld);
      const objectPos = tmpV2.setFromMatrixPosition(this.matrixWorld);
      const dist = objectPos.distanceTo(cameraPos);
      const vFOV = camera.fov * DEG_TO_RAD_FACTOR;
      return 1 / (2 * Math.tan(vFOV / 2) * dist);
    }
    if (camera instanceof THREE.OrthographicCamera) {
      return camera.zoom;
    }
    return 1;
  }
}
