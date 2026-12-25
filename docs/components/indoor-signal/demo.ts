// Library-only adapter. @component/@parameters are resolved by intake, not the authoring preview.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { controls, defaults, normalize } from "../../../src/wireless/indoor-signal/parameters";
import { SignalField, SignalCoverage, SignalPropagation } from "../../../src/wireless/index";
export function initDemo(canvas: HTMLCanvasElement, ctrl: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8edf3');
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(4, 3, 5);
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.set(0, 0.5, 0);
  orbit.update();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 3));
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.position.set(3, 7, 4);
  scene.add(sun);
  let disposed = false;
  const render = () => {
    if (!disposed) renderer.render(scene, camera);
  };

  const wall = { minY: 0, maxY: 1.6 };
  const device = { minY: 0.6, maxY: 1.2 };
  const field = new SignalField({
    rooms: [
      [
        [-3, -2],
        [3, -2],
        [3, 2],
        [-3, 2],
      ],
    ],
    walls: [{ ...wall, a: [0, -2], b: [0, 0], gaps: [] }],
    source: [-1, 0],
    zones: [{ ...device, center: [1, 0], radius: 0.45 }],
  });
  const heat = new SignalCoverage({ field }),
    wave = new SignalPropagation({ field });
  // Visual references belong to the demo, never to the signal calculation.
  const references = new THREE.Group();
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, wall.maxY - wall.minY, 2),
    new THREE.MeshStandardMaterial({ color: 0xcedae2, transparent: true, opacity: 0.48, depthWrite: false }),
  );
  panel.position.set(0, (wall.minY + wall.maxY) / 2, -1);
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, device.maxY - device.minY, 0.56),
    new THREE.MeshStandardMaterial({ color: 0xf2c5be, transparent: true, opacity: 0.68, depthWrite: false }),
  );
  box.position.set(1, (device.minY + device.maxY) / 2, 0);
  references.add(panel, box);
  scene.add(heat, wave, references);
  let current = { ...defaults },
    frame = 0,
    last = 0;
  function animate(time: number) {
    if (disposed) return;
    const dt = last ? Math.min(0.1, (time - last) / 1000) : 0;
    last = time;
    heat.tick(dt);
    wave.setViewport(canvas.height);
    wave.tick(dt);
    render();
    frame = heat.needsFrame || wave.needsFrame ? requestAnimationFrame(animate) : 0;
  }
  const component = {
    getOptions: () => current,
    setOptions(patch: Partial<typeof defaults>) {
      const previous = current;
      current = normalize({ ...current, ...patch });
      const { view, range, loss, speed, height, density, size, period, opacity, duration } = current;
      field.setOptions({ range, loss });
      heat.visible = view !== 2;
      wave.visible = view === 2;
      references.visible = wave.visible;
      heat.setOptions({
        sampleHeight: height,
        mode: view === 1 ? 'step' : 'gradient',
        duration,
        opacity,
      });
      wave.setOptions({ speed, height, density, size, period });
      if (heat.visible && previous.height === height) heat.replay();
      if (!frame) frame = requestAnimationFrame(animate);
    },
    dispose() {
      cancelAnimationFrame(frame);
      for (const mesh of [panel, box]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      heat.dispose();
      wave.dispose();
      field.dispose();
    },
  };
  component.setOptions(defaults);
  const fields = new Map<string, HTMLInputElement>();
  const sync = () => {
    const current = component.getOptions() as Record<string, unknown>;
    for (const [key, input] of fields) {
      if (input.type === 'checkbox') input.checked = Boolean(current[key]);
      else input.value = String(current[key]);
      const output = input.parentElement!.querySelector('output')!;
      output.textContent = String(current[key]);
    }
    canvas.dataset.options = JSON.stringify(current);
    render();
  };
  for (const control of controls) {
    const c = control as {
      key: string;
      type: string;
      label: string;
      unit?: string;
      min?: number;
      max?: number;
      step?: number;
    };
    if (!['range', 'color', 'checkbox'].includes(c.type)) throw Error('请为控件实现Demo适配：' + c.type);
    const row = document.createElement('label');
    row.style.cssText = 'display:block;margin-bottom:12px';
    const title = document.createElement('span');
    title.textContent = c.label + (c.unit ? ' (' + c.unit + ')' : '') + '：';
    const output = document.createElement('output'),
      input = document.createElement('input');
    input.type = c.type;
    input.dataset.key = c.key;
    input.setAttribute('aria-label', c.label);
    input.style.width = c.type === 'checkbox' ? 'auto' : '100%';
    for (const k of ['min', 'max', 'step'] as const) if (c[k] !== undefined) input[k] = String(c[k]);
    input.oninput = () => {
      try {
        component.setOptions({
          [c.key]:
            input.type === 'checkbox'
              ? input.checked
              : input.type === 'range'
                ? Number(input.value)
                : input.value,
        });
        sync();
      } catch (e) {
        sync();
        throw e;
      }
    };
    row.append(title, output, input);
    ctrl.append(row);
    fields.set(c.key, input);
  }
  const reset = document.createElement('button');
  reset.textContent = '恢复默认';
  reset.onclick = () => {
    component.setOptions({ ...defaults });
    sync();
  };
  ctrl.append(reset);
  const resize = () => {
    const box = canvas.parentElement!.getBoundingClientRect();
    renderer.setSize(box.width, box.height, false);
    camera.aspect = box.width / Math.max(1, box.height);
    camera.updateProjectionMatrix();
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas.parentElement!);
  orbit.addEventListener('change', render);
  resize();
  sync();
  return () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    orbit.removeEventListener('change', render);
    orbit.dispose();
    component.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    for (const input of fields.values()) input.oninput = null;
    reset.onclick = null;
    ctrl.replaceChildren();
    canvas.dataset.disposed = 'true';
  };
}
