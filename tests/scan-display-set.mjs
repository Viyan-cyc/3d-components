import assert from 'node:assert/strict';
import * as THREE from 'three';
import {attachSurfaceParticleScan} from '../dist/es/map.js';
const polygon=(id,height,lng=114.06)=>({type:'Feature',id,properties:{height},geometry:{type:'Polygon',coordinates:[[[lng,22.543],[lng+.0002,22.543],[lng+.0002,22.5432],[lng,22.5432],[lng,22.543]]]}});
const a=polygon(1,20),b=polygon(2,40,114.0603),c=polygon(3,60,114.0606),raw=polygon(4,80,114.0609);
const layers=['a','b','retained','raw'].map(id=>({id,type:'fill-extrusion',source:id,minzoom:15}));
const opacity={a:1,b:0,retained:0,raw:0},filters={},data={a:[a],b:[b,c]},drawn={b:[b],retained:[c],raw:[raw]};
const events=new Map();let frame,hold,zoom=16,commits=0;
const map={getStyle:()=>({layers}),getLayer:id=>layers.find(l=>l.id===id),getLayoutProperty:()=> 'visible',getPaintProperty:(id,key)=>key==='fill-extrusion-opacity'?opacity[id]:undefined,getFilter:id=>filters[id],getZoom:()=>zoom,getCenter:()=>({lng:114.06,lat:22.543}),getBearing:()=>0,getPitch:()=>45,
 getSource:id=>data[id]?{type:'geojson',getData:async()=>{if(hold&&id===hold.id){hold.entered();await hold.promise;}return {type:'FeatureCollection',features:data[id]};}}:{type:'vector'},
 getCanvas:()=>({width:800,height:600,clientWidth:800,clientHeight:600}),
 project:()=>({x:400,y:300}),transform:{isPointOnMapSurface:()=>true},
 queryRenderedFeatures:(_bounds,{layers:ids,filter})=>ids.flatMap(id=>(drawn[id]??[]).filter(f=>f.id%16===filter[2]).map(f=>({...f,source:id,layer:{id},geometry:f.geometry}))),
 on:(name,cb)=>{if(!events.has(name))events.set(name,new Set());events.get(name).add(cb);},off:(name,cb)=>events.get(name)?.delete(cb)};
let resolveStatus,rejectStatus;
const binding=attachSurfaceParticleScan({map,scene:new THREE.Group(),origin:[114.06,22.543],invalidate(){},onFrame:cb=>{frame=cb;return()=>{};},getMeshes:()=>[],acceptsLayer:()=>true,completeLayer:id=>id==='a'||id==='b',growth:()=>1,visible:()=>true,onStatus:status=>{if(status.startsWith('采样失败'))rejectStatus?.(Error(status));else{commits++;resolveStatus?.();}}},{enabled:true,radius:200,centerX:0,centerZ:0});
const emit=name=>{for(const cb of [...events.get(name)??[]])cb({});};
async function settled(change){let timeout;const done=new Promise((resolve,reject)=>{resolveStatus=resolve;rejectStatus=reject;timeout=setTimeout(()=>reject(Error('sampling timeout')),5000);});try{change?.();await done;}finally{clearTimeout(timeout);resolveStatus=rejectStatus=undefined;}}
const count=()=>binding.component.userData.surfaceDiagnostics;
await settled();assert.equal(count().buildings,1);assert(binding.component.getState().maxHeight>20&&binding.component.getState().maxHeight<21); // transparent B excluded
await settled(()=>{opacity.b=0;binding.refresh();});assert.equal(count().buildings,1); // candidate cancellation
let release,entered;const reading=new Promise(r=>entered=r);hold={id:'a',entered,promise:new Promise(r=>release=r)};binding.refresh();
await reading;
await settled(()=>{opacity.a=0;opacity.b=1;emit('styledata');emit('render');frame(0);assert.equal(binding.component.visible,false);hold=undefined;release();});
assert.equal(count().buildings,2);assert(binding.component.getState().maxHeight>60); // committed B, not stale A
await settled(()=>{filters.b=['!=',['id'],3];opacity.retained=1;emit('styledata');emit('render');});
assert.equal(count().buildings,2);assert.equal(count().completeFeatures,1);assert.equal(count().fallbackFeatures,1); // filtered complete B + retained vector C
await settled(()=>{opacity.b=0;opacity.retained=0;opacity.raw=1;emit('styledata');emit('render');});
assert.equal(count().buildings,1);assert.equal(count().fallbackFeatures,1);assert(binding.component.getState().maxHeight>80);
// Two visible ranges: A starts at 15; raw ends at 17. No styledata on zoom.
await settled(()=>{layers.find(l=>l.id==='raw').minzoom=10;layers.find(l=>l.id==='raw').maxzoom=17;opacity.a=1;emit('styledata');emit('render');});
assert.equal(count().buildings,2);
for(const [nextZoom,expected] of [[14,1],[16,2],[17,1],[16,2]]){
 await settled(()=>{zoom=nextZoom;emit('moveend');});
 frame(0);assert.equal(count().buildings,expected);assert.equal(binding.component.visible,true,'new valid set must restore at zoom '+nextZoom);
 const revision=binding.component.userData.surfaceCollectionRevision;
 for(let i=0;i<4;i++){emit('render');frame(0);assert.equal(binding.component.visible,true);}
 assert.equal(binding.component.userData.surfaceCollectionRevision,revision);
}
await settled(()=>{zoom=9;emit('zoom');emit('moveend');});assert.equal(count().buildings,0);
binding.dispose();assert([...events.values()].every(v=>v.size===0));
console.log('PASS transparent candidate, cancellation/commit, stale read, filtered complete + retained, raw fallback, zoom and cleanup ('+commits+' commits)');

// Building commits arriving during a slow read queue one refresh instead of cancelling every read.
zoom=16;opacity.a=1;opacity.b=0;opacity.retained=0;opacity.raw=0;
let listener, unsubscribed=false, reads=0, results=0;
const originalSource=map.getSource;
let allowRead, signalRead;
const blocked=new Promise(resolve=>{allowRead=resolve;});
const started=new Promise(resolve=>{signalRead=resolve;});
map.getSource=id=>{
 const source=originalSource(id);
 if(id!=='a')return source;
 return {...source,getData:async()=>{
  const value=await source.getData();
  if(++reads===1){signalRead();await blocked;}
  return value;
 }};
};
let finish,reject;
const committed=new Promise((resolve,fail)=>{finish=resolve;reject=fail;});
const committedBinding=attachSurfaceParticleScan({
 map,scene:new THREE.Group(),origin:[114.06,22.543],invalidate(){},onFrame:()=>()=>{},
 getMeshes:()=>[],acceptsLayer:()=>true,completeLayer:id=>id==='a',growth:()=>1,visible:()=>true,
 onBuildingsCommitted:cb=>{listener=cb;return()=>{unsubscribed=true;};},
 onStatus:status=>{if(status.startsWith('采样失败'))reject(Error(status));else if(++results===2)finish();},
},{enabled:true,radius:200,centerX:0,centerZ:0});
const timeout=setTimeout(()=>reject(Error('continuously updated building sample did not finish')),5000);
try{
 await Promise.race([started,committed]);
 data.a=[a,b];
 listener(1);listener(2);listener(2);listener(3);
 allowRead();
 await committed;
 assert.equal(reads,2);
 assert.equal(committedBinding.component.userData.surfaceCollectionRevision,2);
 assert.equal(committedBinding.component.userData.surfaceDiagnostics.buildings,2);
}finally{clearTimeout(timeout);committedBinding.dispose();}
assert(unsubscribed);assert([...events.values()].every(v=>v.size===0));
console.log('PASS building commits coalesce during a running sample and unsubscribe on disposal');

