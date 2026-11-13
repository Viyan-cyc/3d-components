import maplibregl from 'maplibre-gl';
import {validatePreset,mix} from './schema.js';
import {BaselineRenderer} from './baseline-renderer.js';
import {createOutsideExperience} from './outside.js';
async function createSingleMap(host,input,{onStatus=()=>{},signal,assets={}}={}){
 let preset=validatePreset(input),map,renderer,disposed=false,timer=null,raf=null,pitchTimer=null,interactingPitch=false,loaded=false,initialFailure=null,rejectInitial=null,initialTimer=null;
 const glyphProtocol='candidate-glyph-'+crypto.randomUUID();let protocolRegistered=false;
 const abort=new AbortController();const cancel=()=>abort.abort();signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
 const notice=(kind,message)=>{if(!disposed)onStatus({kind,message});};
 const dispose=()=>{if(disposed)return;disposed=true;abort.abort();signal?.removeEventListener('abort',cancel);clearTimeout(timer);clearTimeout(pitchTimer);clearTimeout(initialTimer);if(raf!==null)cancelAnimationFrame(raf);renderer?.dispose();map?.remove();if(protocolRegistered){maplibregl.removeProtocol(glyphProtocol);protocolRegistered=false;}host.remove();};
 try{
  const response=await fetch(preset.project.styleUrl,{signal:abort.signal});if(!response.ok)throw Error('底图样式HTTP '+response.status);const sourceStyle=await response.json();
  if(abort.signal.aborted)throw new DOMException('Aborted','AbortError');
  // MapLibre deliberately falls back to local glyphs on failed PBF requests.
  // Track the real glyph fetch so fallback cannot count as verified source-style readiness.
  maplibregl.addProtocol(glyphProtocol,async(params,controller)=>{
   const url=decodeURIComponent(params.url.slice(glyphProtocol.length+3));
   try{const response=await fetch(url,{signal:AbortSignal.any([abort.signal,controller.signal])});if(!response.ok)throw Error('字体资源HTTP '+response.status);return {data:await response.arrayBuffer(),cacheControl:response.headers.get('cache-control')};}
   catch(e){if(!disposed&&!abort.signal.aborted&&!controller.signal.aborted){if(!loaded){initialFailure=e;rejectInitial?.(e);}notice('error','字体资源加载失败：'+e.message+'；不视为样式对齐成功');}throw e;}
  });protocolRegistered=true;
  map=new maplibregl.Map({container:host,style:sourceStyle,center:preset.view.center,zoom:preset.view.zoom,bearing:preset.view.bearing,pitch:preset.view.mode==='3d'?preset.view.pitch3d:0,antialias:true,localIdeographFontFamily:"'PingFang SC','Noto Sans CJK SC','Microsoft YaHei',sans-serif",attributionControl:true,pixelRatio:Math.min(devicePixelRatio,2),minZoom:2,maxZoom:19,maxPitch:75,renderWorldCopies:false,transformRequest:(url,type)=>({url:type==='Glyphs'?glyphProtocol+'://'+encodeURIComponent(url):url})});
  map.addControl(new maplibregl.NavigationControl(),'top-left');
  let errors=0;map.on('error',event=>{errors++;if(!loaded){initialFailure=event.error||Error('必要地图资源加载失败');rejectInitial?.(initialFailure);}notice('error','在线地图资源失败：'+(event.error?.message||'未知错误')+'；未替换为演示底图。');});
  const install=()=>{
   if(disposed)return;map.setMaxBounds([[-180+1e-10,-80],[180-1e-10,80]]);
   renderer=new BaselineRenderer(map,preset,error=>{if(!loaded){initialFailure=error;rejectInitial?.(error);}notice('error','地标载入失败：'+error.message);},assets);
   renderer.initialize();
  };
  await new Promise((resolve,reject)=>{
   let settled=false;
   const finish=error=>{if(settled)return;settled=true;clearTimeout(initialTimer);rejectInitial=null;abort.signal.removeEventListener('abort',abortLoad);map.off('idle',ready);map.off('load',onLoad);error?reject(error):resolve();};
   const abortLoad=()=>finish(new DOMException('Aborted','AbortError'));
   const ready=()=>{if(initialFailure)return finish(initialFailure);if(!map.isStyleLoaded()||!map.areTilesLoaded()||!renderer?.ready)return;loaded=true;finish();notice('ready','在线地图已加载 · 本地候选可导出');};
   const onLoad=()=>{try{if(initialFailure)return finish(initialFailure);install();map.on('idle',ready);map.triggerRepaint();}catch(e){finish(e);}};
   rejectInitial=finish;initialTimer=setTimeout(()=>finish(Error('在线地图必要资源加载超时（45秒）')),45000);
   abort.signal.addEventListener('abort',abortLoad,{once:true});if(abort.signal.aborted)return abortLoad();if(initialFailure)return finish(initialFailure);map.once('load',onLoad);
  });
  return {map,get renderer(){return renderer;},dispose,updateDesign(design){if(disposed)throw Error('地图已销毁');const next=validatePreset({...preset,design});renderer.update(next);preset=next;map.triggerRepaint();},snapshot(){const center=map.getCenter(),stable=n=>Number(n.toFixed(9));return {...structuredClone(preset),view:{...preset.view,center:[stable(center.lng),stable(center.lat)],zoom:stable(map.getZoom()),bearing:stable(((map.getBearing()+180)%360+360)%360-180),pitch3d:preset.view.mode==='3d'?stable(map.getPitch()):preset.view.pitch3d}};},
   setMode(mode){if(!['2d','3d'].includes(mode))throw Error('模式无效');preset.view.mode=mode;renderer.setPreset(preset);map.stop();if(mode==='3d')renderer.applyAll();map.easeTo({pitch:mode==='3d'?preset.view.pitch3d:0,duration:mode==='3d'?1000:850});if(mode==='2d')map.once('moveend',()=>{if(!disposed&&preset.view.mode==='2d')renderer.applyAll();});},
   setPitch(value){if(!Number.isFinite(value)||value<0||value>75)throw Error('俯仰超界');preset.view.pitch3d=value;renderer.state.pitch=value;renderer._pitchAdjusting=true;map.stop();if(raf!==null)cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{raf=null;if(!disposed&&preset.view.mode==='3d')map.setPitch(value);});clearTimeout(pitchTimer);pitchTimer=setTimeout(()=>{if(!disposed){renderer._pitchAdjusting=false;renderer.refreshRoundedBuildings();}},220);},
   resetView(){map.stop();map.jumpTo({...preset.view,pitch:preset.view.mode==='3d'?preset.view.pitch3d:0});}
  };
 }catch(e){dispose();throw e;}
}

export async function createMapExperience(host,preset,options={}){
 const next=validatePreset(preset);
 for(const id of next.project.landmarks){const key=id==='oriental-pearl'?'pearl':'halic';if(!options.assets?.[key])throw Error('Explicit landmark asset required: '+id);}
 return next.design.outside.enabled?createOutsideExperience(host,next,options,createSingleMap):createSingleMap(host,next,options);
}
