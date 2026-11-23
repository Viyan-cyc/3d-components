import * as THREE from 'three';
import {queryBuildings} from '../query-buildings';
import maplibregl from 'maplibre-gl';
import type {Map as MapLibreMap} from 'maplibre-gl';

import {SurfaceParticleScan,type SurfaceData} from './index';
import type {ScanOptions} from './parameters';
export interface SurfaceScanHost {
 map:MapLibreMap;
 scene:THREE.Object3D;
 origin:[number,number];
 invalidate:()=>void;
 /** Host scheduler evaluates demand after a frame; state-changing methods invalidate to wake it. */
 onFrame:(callback:(deltaSeconds:number)=>void,demand?:()=>boolean)=>()=>void;
 /** Return full-height local geometry, undoing any current growth transform. Geometry is borrowed. */
 getMeshes:()=>SurfaceData['meshes'];
 /** Explicitly select owned building layers. */
 acceptsLayer:(id:string)=>boolean;
 /** Full GeoJSON sources avoid vector tile clipping. */
 completeLayer:(id:string)=>boolean;
 /** Full displayed height before growth, in metres; defaults to source render_height/height. */
 buildingHeight?:(feature:GeoJSON.Feature)=>number;
 /** Building growth relative to the supplied full displayed heights. */
 growth:()=>number;
 /** Model growth relative to getMeshes matrices. Defaults to growth for legacy callers. */
 meshGrowth?:()=>number;
 visible:()=>boolean;
 /** Optional authoritative building commit notifications from the map owner. */
 onBuildingsCommitted?:(listener:(revision:number)=>void)=>()=>void;
 /** Optional notification for committed changes to independently loaded models. */
 onMeshesChanged?:(listener:()=>void)=>()=>void;
 onUpdate?:()=>void;
 onStatus?:(status:string)=>void;
}

/** Attach a scan to a shared-depth Three/MapLibre host. Does not own the map, renderer or models. */
export function attachSurfaceParticleScan(host:SurfaceScanHost,options:Partial<ScanOptions>={}){
 const {map,origin}=host;
 let layerDirty=true,layerSignature='',committedState='';
 const displayState=()=>JSON.stringify((map.getStyle().layers??[]).filter(l=>l.type==='fill-extrusion'&&host.acceptsLayer(l.id)).map(l=>[l.id,'source' in l?l.source:undefined,l.minzoom,l.maxzoom,map.getLayoutProperty(l.id,'visibility'),map.getPaintProperty(l.id,'fill-extrusion-opacity'),map.getFilter(l.id),shown(l.id)]));
 const shown=(id:string)=>{const l=map.getLayer(id);if(!l)return false;const zoom=map.getZoom();return map.getLayoutProperty(id,'visibility')!=='none'&&map.getPaintProperty(id,'fill-extrusion-opacity')!==0&&(l.minzoom===undefined||zoom>=l.minzoom)&&(l.maxzoom===undefined||zoom<l.maxzoom);};
 const featureKey=(f:GeoJSON.Feature)=>f.id!==undefined?'id:'+f.id:f.properties?.__roundKey!==undefined?'round:'+f.properties.__roundKey:null;
 let disposed=false,timer:ReturnType<typeof setTimeout>|undefined,busy=false,pending=false,modelReady=false,lastSignature="",generation=0;
 let collectionRevision=0;
 const invalidate=()=>{if(!disposed)host.invalidate();};
 const component=new SurfaceParticleScan(invalidate,options);host.scene.add(component);

 const mc=maplibregl.MercatorCoordinate.fromLngLat(origin),unit=mc.meterInMercatorCoordinateUnits();
 const local=(ll:number[]):[number,number]=>{const p=maplibregl.MercatorCoordinate.fromLngLat([ll[0]!,ll[1]!]);return [(p.x-mc.x)/unit,(p.y-mc.y)/unit];};

 const collect=async()=>{
  timer=undefined;
  if(disposed)return;
  if(busy){pending=true;return;}busy=true;const request=generation,state=displayState();
  const stale=()=>disposed||request!==generation||state!==displayState();
  try{
   const data:SurfaceData={buildings:[],meshes:[]};
   const layers=(map.getStyle().layers??[]).filter(l=>l.type==='fill-extrusion'&&host.acceptsLayer(l.id)&&shown(l.id)).map(l=>l.id);
   const features:GeoJSON.Feature[]=[];let complete=0,fallback=0;
   for(const id of layers){
    const layer=map.getLayer(id);if(!layer||!('source' in layer))continue;
    const source=typeof layer.source==='string'?map.getSource(layer.source):undefined;
    if(host.completeLayer(id)&&source?.type==='geojson'){
     const collection=await (source as maplibregl.GeoJSONSource).getData();
     if(stale()){pending=!disposed;return;}
     const all=collection.type==='FeatureCollection'?collection.features:collection.type==='Feature'?[collection]:[];
     if(map.getFilter(id)){
      // Let the map evaluate its own filter. Restore complete geometry only by
      // stable identity; never infer that equal properties mean equal buildings.
      const selected=await queryBuildings(map,[id],stale);
      if(!selected){pending=!disposed;return;}
      const byKey=new Map(all.map(f=>[featureKey(f),f]).filter(([key])=>key!==null) as [string,GeoJSON.Feature][]);
      for(const f of selected){const key=featureKey(f),full=key===null?undefined:byKey.get(key);features.push(full??f);if(full)complete++;else fallback++;}
     }else{features.push(...all);complete+=all.length;}
    }else{const queried=await queryBuildings(map,[id],stale);if(!queried){pending=!disposed;return;}features.push(...queried);fallback+=queried.length;}

   }
   const seen=new Set<string>();let sliceStart=performance.now();
   for(const f of features){const g=f.geometry;if(!g)continue;if(g.type!=='Polygon'&&g.type!=='MultiPolygon')continue;const h=Number(host.buildingHeight?host.buildingHeight(f):(f.properties?.render_height??f.properties?.height??6));if(!Number.isFinite(h)||h<=0)continue;
    for(const coordinates of g.type==='Polygon'?[g.coordinates]:g.coordinates){if(performance.now()-sliceStart>=4){await new Promise<void>(r=>setTimeout(r,0));sliceStart=performance.now();if(stale()){pending=!disposed;return;}}const rings=coordinates.map(r=>r.map(local)),key=JSON.stringify([rings,h]);if(seen.has(key))continue;seen.add(key);data.buildings.push({rings,height:h});}
   }
   data.meshes=host.getMeshes();
   if(stale()){pending=!disposed;return;}
   const signature=[...seen].sort().join('|')+'#'+data.meshes.map(m=>m.geometry.uuid+':'+m.matrix.elements.map(v=>v.toFixed(6)).join(',')).join('|');
   if(signature!==lastSignature){const committed=await component.setDataAsync(data,stale);if(!committed){pending=!disposed;return;}lastSignature=signature;}
   if(stale()){pending=!disposed;return;}
   committedState=state;layerSignature=state;invalidate();
   modelReady=data.meshes.length>0;
   component.userData.surfaceCollectionRevision=++collectionRevision;
   component.userData.surfaceDiagnostics={completeFeatures:complete,fallbackFeatures:fallback,buildings:data.buildings.length,meshes:data.meshes.length};
   if(!disposed)host.onStatus?.(`完整轮廓 ${complete} · 查询回退 ${fallback}；${data.buildings.length} 个建筑轮廓 · ${data.meshes.length} 个模型网格`);
  }catch(error){if(!disposed)host.onStatus?.('采样失败：'+String(error));}finally{busy=false;if(pending&&!disposed){pending=false;schedule();}}
 };
 // Coalesce new data without invalidating an in-flight sample of the same display state.
 const schedule=()=>{
  if(disposed)return;
  if(busy){pending=true;return;}
  if(timer===undefined)timer=setTimeout(collect,180);
 };
 let buildingRevision:number|undefined;
 const stopBuildings=host.onBuildingsCommitted?.(revision=>{
  if(revision===buildingRevision)return;
  buildingRevision=revision;
  schedule();
 });
 const stopMeshes=host.onMeshesChanged?.(schedule);
 const onSource=(e:{sourceId?:string;isSourceLoaded?:boolean;sourceDataType?:string})=>{
  if(e.sourceDataType!=='content'||!e.isSourceLoaded||!e.sourceId)return;
  const visibleSource=(map.getStyle().layers??[]).some(l=>l.type==='fill-extrusion'&&l.source===e.sourceId
   &&host.acceptsLayer(l.id)&&shown(l.id)&&(!stopBuildings||!host.completeLayer(l.id)));
  if(visibleSource)schedule();
 };
 // Style events include repeated unchanged assignments. Compare only accepted
 // building-layer state after rendering; a committed buffer switch must refresh
 // sampling even when updateData has no geometry changes or content event.
 const onStyle=()=>{layerDirty=true;};
 const onMoveEnd=()=>{layerDirty=true;generation++;schedule();};
 const onStyleLoad=()=>{layerDirty=true;generation++;committedState='';schedule();};
 const onRender=()=>{if(disposed||!layerDirty)return;layerDirty=false;
  const signature=displayState();
  if(signature!==layerSignature){layerSignature=signature;schedule();}
 };
 map.on('styledata',onStyle);map.on('render',onRender);
 map.on('zoom',onStyle);map.on('moveend',onMoveEnd);map.on('sourcedata',onSource);map.on('style.load',onStyleLoad);
 const stop=host.onFrame(delta=>{
  if(disposed)return;
  const canvas=map.getCanvas(),growth=host.growth();
  component.setFrame(growth,canvas.width/Math.max(1,canvas.clientWidth),canvas.width,canvas.height,host.visible()&&committedState===(layerDirty?displayState():layerSignature),host.meshGrowth?.()??growth);
  if(!stopMeshes&&!modelReady&&host.getMeshes().length){modelReady=true;schedule();}
  if(lastSignature && component.tick(delta))invalidate();if(!disposed)host.onUpdate?.();
 },()=>!disposed&&!!lastSignature&&component.getState().playing&&component.getState().enabled&&host.visible());
 schedule();invalidate();
 return {component,refresh:schedule,dispose:()=>{if(disposed)return;disposed=true;pending=false;clearTimeout(timer);stopBuildings?.();stopMeshes?.();stop();map.off('styledata',onStyle);map.off('render',onRender);map.off('zoom',onStyle);map.off('moveend',onMoveEnd);map.off('sourcedata',onSource);map.off('style.load',onStyleLoad);component.dispose();}};
}
