import assert from 'node:assert/strict';
import * as THREE from 'three';
import {generateHeatRecords,HeatField,attachSurfaceParticleScan} from '../dist/es/map.js';
// Run against a freshly built package: npm run build && node tests/map-contracts.mjs.
const options={origin:[114.0595,22.5432]};const before=JSON.stringify(options);
const records=generateHeatRecords([114.058,22.542,114.061,22.545],()=>270,options);
assert(records.length>100);assert(records.every(r=>r.value===255));assert.equal(JSON.stringify(options),before);
const field=new HeatField(options);field.setData(records);const snapshot=field.getSnapshot();
assert.equal(snapshot.cells.length,snapshot.width*snapshot.height);field.dispose();
assert.throws(()=>generateHeatRecords([-180,-80,180,80],()=>1,options),/超限/);
assert.throws(()=>generateHeatRecords([114,22,115,23],()=>NaN,{...options,cellSizeMeters:10000}),/有限/);
console.log('PASS dense cells, unique cells, bounded values, unchanged options, range cap, invalid-value rejection');

const listeners=new Map();let frame,demand,removed=false,wakes=0,ready;
const completed=new Promise(resolve=>ready=resolve);
const id='buildings',layer={id,type:'fill-extrusion',source:'source'};
const map={getZoom:()=>16,getPaintProperty:()=>1,getFilter:()=>undefined,getStyle:()=>({layers:[layer]}),getLayer:()=>layer,getLayoutProperty:()=> 'visible',
 getSource:()=>({type:'geojson',getData:async()=>({type:'FeatureCollection',features:[{type:'Feature',properties:{height:100},geometry:{type:'Polygon',coordinates:[[[114.06,22.543],[114.0604,22.543],[114.0604,22.5434],[114.06,22.5434],[114.06,22.543]]]}}]})}),
 getCanvas:()=>({width:800,height:600,clientWidth:800}),
 on:(name,cb)=>listeners.set(name,cb),off:(name)=>listeners.delete(name)};
const scene=new THREE.Group();
const binding=attachSurfaceParticleScan({map,scene,origin:[114.06,22.543],invalidate:()=>wakes++,onFrame:(cb,d)=>{frame=cb;demand=d;return()=>removed=true;},getMeshes:()=>[],acceptsLayer:()=>true,completeLayer:()=>true,growth:()=>1,visible:()=>true,onStatus:ready},{enabled:true,radius:100});
frame(9);assert.equal(binding.component.getState().progress,0);assert.equal(demand(),false);
await Promise.race([completed,new Promise((_,reject)=>setTimeout(()=>reject(Error('sampling timeout')),5000))]);
assert(binding.component.getState().count>0);assert.equal(binding.component.userData.surfaceDiagnostics.buildings,1);
frame(.5);assert(binding.component.getState().progress>0);binding.component.pause();assert.equal(demand(),false);
const previous=wakes;binding.component.play();assert(wakes>previous);assert.equal(demand(),true);
binding.dispose();assert(removed);assert.equal(listeners.size,0);assert.equal(scene.children.length,0);
console.log('PASS first-play waits for surfaces; samples real footprint; pause/play demand; lifecycle cleanup');
