import { revealDesignerMap } from './map-ready';
import * as THREE from 'three';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapRuntime, MapPresentation } from '../../src/map';

/** Documentation-only public basemap; runtime and skill keep caller-provided style URLs. */
const DEMO_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
export function mapDemo(canvas: HTMLCanvasElement, ctrl: HTMLElement, mode: 'runtime' | 'presentation') {
  const host = document.createElement('div');
  host.style.cssText = 'position:relative;flex:1;min-width:0;height:420px;';
  canvas.replaceWith(host);

  let cancelReveal: (() => void) | undefined;
  let disposed = false;
  let attempt = 0;
  let pending: AbortController | undefined;
  let runtime: MapRuntime | undefined;
  let renderer: THREE.WebGLRenderer | undefined;
  let presentation: MapPresentation | undefined;
  let observer: ResizeObserver | undefined;
  let mesh: THREE.Mesh | undefined;
  const release = () => { cancelReveal?.();cancelReveal=undefined;observer?.disconnect(); observer=undefined; presentation?.dispose(); presentation=undefined; runtime?.setFrameTarget(); mesh?.geometry.dispose(); if(mesh)(mesh.material as THREE.Material).dispose(); mesh=undefined; renderer?.dispose(); renderer=undefined; runtime?.dispose(); runtime=undefined; };
  const start = () => {
    if (disposed) return;
    const ticket = ++attempt;
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    release();
    host.style.visibility='hidden';
    ctrl.innerHTML = '<p role="status">正在加载外网地图…</p>';
    void MapRuntime.create({ host, style: DEMO_STYLE_URL, origin: [114.06,22.54], zoom: 15.5, pitch: 30, loadTimeoutMs: 30000, signal: controller.signal }).then(r => {
    if (disposed || ticket !== attempt) { r.dispose(); return; }
    pending = undefined;
    runtime = r;
    ctrl.innerHTML = `<label>倾角 <input data-pitch type="range" min="0" max="60" value="30"></label><label>缩放 <input data-zoom type="range" min="13" max="18" step="0.1" value="15.5"></label><label><input data-visible type="checkbox" checked>显示${mode === 'runtime' ? '模型' : '所选内容'}</label><button data-reset>复位视角</button><p data-status>地图宿主演示</p>`;
    const status = ctrl.querySelector<HTMLElement>('[data-status]')!;
    // Use the migrated designer palette in every map demo.
    presentation = new MapPresentation(r.map, {theme:'light',pitch:30});
    if (mode === 'presentation') {
      let saved = presentation.getState();
      status.textContent='真实在线底图；调整五类整体外观。快照仅保存在本次演示内存中。';
      ctrl.insertAdjacentHTML('beforeend', '<label>主题 <select data-theme><option value="light">浅色</option><option value="dark">深色</option></select></label><label>内容 <select data-surface><option value="building">建筑</option><option value="road">道路</option><option value="water">水面</option><option value="ground">地面</option><option value="greenery">绿地</option></select></label><label>颜色 <input data-color type="color" value="#ffffff"></label><button data-clear>清除全部覆盖</button><button data-save>记录快照</button><button data-restore>恢复快照</button>');
      const selected = () => ctrl.querySelector<HTMLSelectElement>('[data-surface]')!.value;
      const syncSurface = () => {
        const surface = presentation!.listSurfaces().find(s=>s.id===selected());
        ctrl.querySelector<HTMLInputElement>('[data-color]')!.value=surface?.color??'#ffffff';
        ctrl.querySelector<HTMLInputElement>('[data-visible]')!.checked=surface?.visible??true;
        ctrl.querySelector<HTMLSelectElement>('[data-theme]')!.value=presentation!.getState().theme;
      };
      ctrl.querySelector<HTMLSelectElement>('[data-theme]')!.onchange = e => {presentation!.setTheme((e.target as HTMLSelectElement).value as 'light'|'dark');syncSurface();};
      ctrl.querySelector<HTMLSelectElement>('[data-surface]')!.onchange = syncSurface;
      ctrl.querySelector<HTMLInputElement>('[data-color]')!.oninput = e => presentation!.updateSurface(selected(),{color:(e.target as HTMLInputElement).value});
      ctrl.querySelector<HTMLButtonElement>('[data-clear]')!.onclick = () => {presentation!.applyState({...presentation!.getState(),overrides:{}});syncSurface();};
      ctrl.querySelector<HTMLButtonElement>('[data-save]')!.onclick = () => {saved=presentation!.getState();status.textContent='已记录当前主题与外观快照。';};
      ctrl.querySelector<HTMLButtonElement>('[data-restore]')!.onclick = () => {presentation!.applyState(saved);syncSurface();};
      syncSurface();
    } else {
      renderer = new THREE.WebGLRenderer({canvas:r.canvas,context:r.context as WebGL2RenderingContext});
      renderer.autoClear = false;
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
      mesh = new THREE.Mesh(new THREE.BoxGeometry(60,100,60),new THREE.MeshBasicMaterial({color:'#ffffff'}));
      mesh.position.y=50;scene.add(mesh);
      r.setFrameTarget({camera,draw:()=>{renderer!.resetState();renderer!.render(scene,camera);renderer!.resetState();}});
      status.textContent='白色方块是共享地图画布中的 Three 模型，底图仍由 MapLibre 绘制；方块仅用于演示。';
    }
    ctrl.querySelector<HTMLInputElement>('[data-pitch]')!.oninput = e => r.map.setPitch(+(e.target as HTMLInputElement).value);
    ctrl.querySelector<HTMLInputElement>('[data-zoom]')!.oninput = e => r.map.setZoom(+(e.target as HTMLInputElement).value);
    ctrl.querySelector<HTMLInputElement>('[data-visible]')!.onchange = e => { const visible=(e.target as HTMLInputElement).checked; if(mode === 'presentation' && presentation)presentation.updateSurface(ctrl.querySelector<HTMLSelectElement>('[data-surface]')!.value,{visible});if(mesh)mesh.visible=visible;r.requestFrame(); };
    ctrl.querySelector<HTMLButtonElement>('[data-reset]')!.onclick = () => {r.map.jumpTo({center:[114.06,22.54],zoom:15.5,pitch:30,bearing:0});};
    const sync = () => {ctrl.querySelector<HTMLInputElement>('[data-pitch]')!.value=String(r.map.getPitch());ctrl.querySelector<HTMLInputElement>('[data-zoom]')!.value=String(r.map.getZoom());};
    r.map.on('moveend',sync);
    const warning=document.createElement('p'); warning.setAttribute('role','status'); ctrl.append(warning);
    r.map.on('error', () => { warning.textContent='地图资源加载失败，请检查网络后重试。'; if(!warning.querySelector('button')) { const retry=document.createElement('button'); retry.textContent='重新加载地图'; retry.onclick=start; warning.append(retry); } });
    cancelReveal = revealDesignerMap(r,host);
    observer = new ResizeObserver(()=>r.resize(1));observer.observe(host);r.resize(1);
    }).catch(error => {
      if(disposed || ticket !== attempt)return;
      pending = undefined;
      release();
      ctrl.replaceChildren();
      const message=document.createElement('p');message.setAttribute('role','alert');message.textContent=`外网地图加载失败：${String(error)}`;
      const retry=document.createElement('button');retry.textContent='重试加载';retry.onclick=start;
      ctrl.append(message,retry);
    });
  };
  start();
  return () => { disposed=true;++attempt;pending?.abort();pending=undefined;release();host.remove(); };
}
