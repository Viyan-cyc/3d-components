import assert from 'node:assert/strict';
import {queryBuildings} from '../src/map/query-buildings.ts';

// Recorded failure: a sky-crossing rectangle returns only a distant feature;
// the same viewport below the surface boundary returns the visible buildings.
let horizon=106.3,zoom=15.85236312401301,calls=[],cancel=false;
const events=new Set();
const features=Array.from({length:81},(_,id)=>({id,layer:{id:'buildings'},source:'vector',sourceLayer:'building',properties:{height:80},geometry:{type:'Polygon',coordinates:[]}}));
const map={
 getCanvas:()=>({clientWidth:743,clientHeight:826}),getCenter:()=>({lng:114.05945995875095,lat:22.545900312720903}),getZoom:()=>zoom,getPitch:()=>73.49330658645174,getBearing:()=>-25.785038505190755,
 getLayer:()=>({source:'vector','source-layer':'building'}),getFilter:()=>null,getLayoutProperty:()=> 'visible',getPaintProperty:()=>80,
 project:()=>({x:371.5,y:413}),transform:{isPointOnMapSurface:p=>p.y>horizon},
 on:(_name,fn)=>events.add(fn),off:(_name,fn)=>events.delete(fn),
 queryRenderedFeatures:(bounds,options)=>{
  const top=options?bounds[0][1]:0;options??=bounds;
  calls.push(top);
  const selected=top>horizon?features:[features[80]];
  return selected.filter(f=>f.id%16===options.filter[2]);
 },
};
assert.equal((await queryBuildings(map,['buildings'])).length,81);
assert.equal(calls.length,16);assert(calls.every(y=>y>horizon&&y<=horizon+1.5));assert.equal(events.size,0);
horizon=-100;calls=[];
assert.equal((await queryBuildings(map,['buildings'])).length,81);assert(calls.every(y=>y===0));
calls=[];setTimeout(()=>{zoom++;},0);
assert.equal(await queryBuildings(map,['buildings']),null);assert.equal(calls.length,0);assert.equal(events.size,0);
cancel=true;assert.equal(await queryBuildings(map,['buildings'],()=>cancel),null);assert.equal(events.size,0);
console.log('PASS horizon viewport, normal viewport, partition coverage and stale/cancel cleanup');
