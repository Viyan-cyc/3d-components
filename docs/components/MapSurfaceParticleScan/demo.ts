import { revealDesignerMap } from '../../shared/map-ready';
import { MapRuntime, MapSurfaceParticleScan, MapPresentation } from '../../../src/map';
import 'maplibre-gl/dist/maplibre-gl.css';
export function initDemo(canvas: HTMLCanvasElement, ctrl: HTMLElement) {
  const host=document.createElement('div');host.style.cssText='position:relative;flex:1;height:480px';canvas.replaceWith(host);
  ctrl.innerHTML='<label>地图样式 URL<input data-style value="https://tiles.openfreemap.org/styles/liberty"></label><button data-start>加载地图</button><label><input data-enable type="checkbox" checked>开启扫描</label><label><input data-pause type="checkbox">暂停</label><label>采样间距<input data-spacing type="number" min="1" max="100" value="10"></label><label>预算<input data-count type="number" min="1000" max="80000" value="12000"></label><label>像素比<input data-ratio type="number" min="0.5" max="2" step="0.5" value="1"></label><button data-reload>重载样式</button><p role="status"></p>';
  const status=ctrl.querySelector('p')!;let presentation:MapPresentation|undefined;let runtime:MapRuntime|undefined,scan:MapSurfaceParticleScan|undefined,controller:AbortController|undefined,disposed=false,ticket=0;
  let cancelReveal:(()=>void)|undefined;
  const release=()=>{cancelReveal?.();cancelReveal=undefined;scan?.dispose();scan=undefined;presentation?.dispose();presentation=undefined;runtime?.dispose();runtime=undefined;};
  const start=async()=>{const current=++ticket;controller?.abort();controller=new AbortController();release();host.style.visibility='hidden';status.textContent='正在准备设计师地图…';
    try{const r=await MapRuntime.create({host,style:ctrl.querySelector<HTMLInputElement>('[data-style]')!.value,origin:[114.06,22.54],zoom:16,pitch:50,signal:controller.signal,loadTimeoutMs:30000});if(disposed||current!==ticket){r.dispose();return;}runtime=r;presentation=new MapPresentation(r.map,{theme:'light',pitch:50});
      const layers=(r.map.getStyle().layers??[]).filter(l=>l.type==='fill-extrusion').map(l=>l.id);
      scan=new MapSurfaceParticleScan(r,{enabled:true,radius:500,buildingLayerIds:layers,onStatus:s=>{status.textContent=`${s.count}粒子 · 请求${s.requestedSpacing}m / 实际${s.effectiveSpacing.toFixed(2)}m · 重建${s.rebuildMs.toFixed(1)}ms · ${s.warnings.join(' ')}`;}});
      cancelReveal=revealDesignerMap(r,host);
      r.map.on('error',()=>{status.textContent='地图资源加载失败，请检查网络或更换样式URL。';});
    }catch(e){if(current===ticket&&!disposed)status.textContent=String(e);}};
  ctrl.querySelector<HTMLButtonElement>('[data-start]')!.onclick=()=>void start();
  ctrl.querySelector<HTMLInputElement>('[data-enable]')!.onchange=e=>scan?.setOptions({enabled:(e.target as HTMLInputElement).checked});
  ctrl.querySelector<HTMLInputElement>('[data-pause]')!.onchange=e=>scan?.setOptions({paused:(e.target as HTMLInputElement).checked});
  for(const key of ['spacing','count'] as const)ctrl.querySelector<HTMLInputElement>(`[data-${key}]`)!.onchange=e=>{try{scan?.setOptions({[key]:Number((e.target as HTMLInputElement).value)});}catch(error){status.textContent=String(error);}};
  ctrl.querySelector<HTMLInputElement>('[data-ratio]')!.onchange=e=>runtime?.resize(Number((e.target as HTMLInputElement).value));
  ctrl.querySelector<HTMLButtonElement>('[data-reload]')!.onclick=()=>runtime?.map.setStyle(ctrl.querySelector<HTMLInputElement>('[data-style]')!.value);
  const observer=new ResizeObserver(()=>runtime?.map.resize());observer.observe(host);void start();
  return()=>{disposed=true;++ticket;controller?.abort();observer.disconnect();release();host.remove();};
}
