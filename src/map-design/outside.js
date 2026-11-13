import {validatePreset} from './schema.js';
export function cameraKey(map,revision){const c=map.getCenter(),canvas=map.getCanvas(),p=map.getPadding();return JSON.stringify([revision,c.lng,c.lat,map.getZoom(),map.getBearing(),map.getPitch(),map.getRoll?.()||0,map.getCenterElevation?.()||0,p.top,p.right,p.bottom,p.left,map.getProjection()?.type,canvas.width,canvas.height].map(v=>typeof v==='number'?Math.round(v*1e9)/1e9:v));}
export function boundaryPath(map,boundary){const path=new Path2D(),polys=boundary.type==='Polygon'?[boundary.coordinates]:boundary.coordinates;for(const poly of polys)for(const ring of poly){ring.forEach((ll,i)=>{const p=map.project(ll);i?path.lineTo(p.x,p.y):path.moveTo(p.x,p.y);});path.closePath();}return path;}
export function outsidePreset(input){const p=structuredClone(input),o=p.design.outside.themes[p.design.theme],t=p.design.themes[p.design.theme];Object.assign(t,{ground:o.groundColor,road:o.roadColor,roadOutline:o.roadOutlineColor,roadOutlineWidth:o.roadOutlineWidth,water:o.waterColor,green:o.greenColor,greenParkOpacity:o.greenOpacity,greenWoodOpacity:o.greenOpacity,greenGrassOpacity:o.greenOpacity,greenOtherOpacity:o.greenOpacity,building:o.buildingColor,buildingGlow:0,placeColor:o.placeColor,roadMajorColor:o.roadMajorColor,roadMinorColor:o.roadMinorColor,labelHalo:o.labelHaloColor,pearlColor:o.buildingColor});return p;}
export function applyOutsidePaint(api,preset){const o=preset.design.outside.themes[preset.design.theme];for(const l of api.map.getStyle().layers){if(l.type==='symbol'&&l.layout?.['text-field'])api.map.setPaintProperty(l.id,'text-opacity',o.labelOpacity);if(l.type==='fill-extrusion')api.map.setPaintProperty(l.id,'fill-extrusion-color',o.buildingColor);}api.map.triggerRepaint();}
// Only matching rendered frames are published. The two WebGL canvases are never visible.
export async function createOutsideExperience(host,input,options,createSingle){
 let preset=validatePreset(input),inner,outer,disposed=false,revision=0,resizeObserver,lastKey='',frames=[[],[]],commits=0;const abort=new AbortController();const cancel=()=>abort.abort();options.signal?.addEventListener('abort',cancel,{once:true});if(options.signal?.aborted)cancel();
 const a=document.createElement('div'),b=document.createElement('div'),display=document.createElement('canvas');a.className='inside-map';b.className='outside-map';display.className='composite-map';for(const el of [a,b,display])Object.assign(el.style,{position:'absolute',inset:'0',width:'100%',height:'100%'});display.style.pointerEvents='none';host.append(a,b,display);
 const listeners=[];const on=(map,e,fn)=>{map.on(e,fn);listeners.push([map,e,fn]);};
 const clear=()=>{for(const side of frames)for(const f of side){f.canvas.width=1;f.canvas.height=1;}frames=[[],[]];};
 const dispose=()=>{if(disposed)return;disposed=true;abort.abort();options.signal?.removeEventListener('abort',cancel);resizeObserver?.disconnect();for(const [m,e,fn] of listeners)m.off(e,fn);clear();inner?.dispose();outer?.dispose();display.width=display.height=1;host.remove();};
 try{
  inner=await createSingle(a,preset,{...options,signal:abort.signal,onStatus:e=>{if(e.kind==='error')options.onStatus?.(e);}});
  outer=await createSingle(b,outsidePreset(preset),{...options,signal:abort.signal,onStatus:e=>{if(e.kind==='error')options.onStatus?.(e);}});
  if(abort.signal.aborted)throw new DOMException('Aborted','AbortError');
  a.querySelector('canvas').style.opacity='0';b.querySelector('canvas').style.opacity='0';b.style.pointerEvents='none';b.querySelector('.maplibregl-control-container').style.display='none';
  // Keep inside controls above the single visible canvas.
  display.style.zIndex='1';a.style.zIndex='2';a.style.setProperty('background-color','transparent','important');a.style.pointerEvents='none';a.querySelector('canvas').style.pointerEvents='auto';a.querySelector('.maplibregl-control-container').style.pointerEvents='auto';
  // The control host sits above the composite; every sky update must keep it transparent.
  const applyInnerSky=inner.renderer.applySky.bind(inner.renderer);inner.renderer.applySky=()=>{applyInnerSky();a.style.backgroundColor='transparent';};inner.renderer.applySky();
  const sync=()=>{if(disposed)return;const m=inner.map,c=m.getCenter();outer.map.jumpTo({center:[c.lng,c.lat],zoom:m.getZoom(),bearing:m.getBearing(),pitch:m.getPitch(),roll:m.getRoll?.()||0,elevation:m.getCenterElevation?.()||0,padding:m.getPadding()});};
  const compose=()=>{for(const inside of frames[0]){const outside=frames[1].find(f=>f.key===inside.key);if(!outside)continue;
   const w=inside.canvas.width,h=inside.canvas.height;if(outside.canvas.width!==w||outside.canvas.height!==h)continue;
   if(display.width!==w||display.height!==h){display.width=w;display.height=h;}
   const ctx=display.getContext('2d'),ratio=w/inside.cssWidth;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);ctx.drawImage(outside.canvas,0,0);ctx.save();ctx.scale(ratio,ratio);ctx.clip(inside.path,'evenodd');ctx.drawImage(inside.canvas,0,0,w/ratio,h/ratio);ctx.restore();
   const o=preset.design.outside.themes[preset.design.theme];if(preset.design.outside.borderEnabled&&o.borderWidth>0&&o.borderOpacity>0){ctx.save();ctx.scale(ratio,ratio);const outsideClip=new Path2D();outsideClip.rect(0,0,w/ratio,h/ratio);outsideClip.addPath(inside.path);ctx.clip(outsideClip,'evenodd');ctx.strokeStyle=o.borderColor;ctx.globalAlpha=o.borderOpacity;ctx.lineWidth=o.borderWidth*2;ctx.lineJoin='round';ctx.stroke(inside.path);ctx.restore();}
   lastKey=inside.key;commits++;display.dataset.frameKey=lastKey;display.dataset.commits=String(commits);display.dataset.revision=String(revision);break;
  }};
  const capture=(side,api)=>{if(disposed)return;const c=api.map.getCanvas();if(!c.width||!c.height)return;const key=cameraKey(api.map,revision),copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;copy.getContext('2d').drawImage(c,0,0);const frame={key,canvas:copy,cssWidth:c.clientWidth,path:side===0?boundaryPath(api.map,preset.project.boundary):null};const prior=frames[side].findIndex(f=>f.key===key);if(prior>=0){frames[side][prior].canvas.width=1;frames[side].splice(prior,1);}frames[side].unshift(frame);while(frames[side].length>2){const old=frames[side].pop();old.canvas.width=old.canvas.height=1;}compose();};
  on(inner.map,'move',sync);on(inner.map,'render',()=>capture(0,inner));on(outer.map,'render',()=>capture(1,outer));
  // Recover a missing camera frame once at idle; rendered frames remain valid while tiles upload.
  for(const [side,api] of [[0,inner],[1,outer]])on(api.map,'idle',()=>{if(!disposed&&!frames[side].some(f=>f.key===cameraKey(api.map,revision)))api.map.triggerRepaint();});
  resizeObserver=new ResizeObserver(()=>{if(disposed)return;clear();inner.map.resize();outer.map.resize();sync();inner.map.triggerRepaint();outer.map.triggerRepaint();});resizeObserver.observe(host);
  const originalMaterial=outer.renderer.applyBuildingMaterial.bind(outer.renderer);outer.renderer.applyBuildingMaterial=()=>{originalMaterial();applyOutsidePaint(outer,preset);};
  applyOutsidePaint(outer,preset);sync();inner.map.triggerRepaint();outer.map.triggerRepaint();
  await new Promise((resolve,reject)=>{const started=performance.now();const poll=()=>{if(disposed||abort.signal.aborted)return reject(new DOMException('Aborted','AbortError'));if(commits)return resolve();if(performance.now()-started>15000)return reject(Error('范围内外画面未能同步'));setTimeout(poll,30);};poll();});
  options.onStatus?.({kind:'ready',message:'在线地图已加载 · 内外同帧合成 / 本地候选可导出'});
  return {map:inner.map,outsideMap:outer.map,get renderer(){return inner.renderer;},display,dispose,snapshot(){const p=inner.snapshot();p.design=structuredClone(preset.design);return p;},
   updateDesign(design){const next=validatePreset({...preset,design});if(!next.design.outside.enabled)throw Error('范围模式切换需要重新创建');preset=next;revision++;clear();inner.updateDesign(design);outer.updateDesign(outsidePreset(next).design);applyOutsidePaint(outer,preset);a.style.setProperty('background-color','transparent','important');sync();inner.map.triggerRepaint();outer.map.triggerRepaint();},
   setMode(mode){preset.view.mode=mode;inner.setMode(mode);outer.setMode(mode);sync();},setPitch(value){preset.view.pitch3d=value;inner.setPitch(value);outer.setPitch(value);sync();},resetView(){inner.resetView();sync();},
   diagnostics(){return {commits,lastKey,revision,bufferSizes:frames.map(s=>s.length),innerKey:cameraKey(inner.map,revision),outerKey:cameraKey(outer.map,revision)};}
  };
 }catch(e){dispose();throw e;}
}


