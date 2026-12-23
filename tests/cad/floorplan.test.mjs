import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveFloorplan} from '../../src/cad/auto.mjs';
const walls=[[5,5,405,5],[5,5,5,305],[405,5,405,305],[5,305,405,305],[205,5,205,305]].map(([x,y,u,v])=>({a:[x,y],b:[u,v],width:10}));
const plan={version:1,size:[420,320],mpp:.02,walls};
test('shared wall, two rooms, one attached opening',()=>{
 const {rooms,candidate}=resolveFloorplan({...plan,walls:walls.map((w,i)=>i===4?{...w,openings:[{from:60,to:110,kind:'door'}]}:w)});
 assert.equal(rooms.length,2);
 assert.equal(rooms[0].area,24);
 const door=candidate.elements.find(e=>e.kind==='door');
 assert.equal(door.wallId,candidate.elements.filter(e=>e.kind==='wall')[4].id);
});
test('reject unsupported evidence',()=>{
 for(const patch of [{walls:[]},{walls:walls.slice(0,3)},{mpp:0},{objects:[{model:'bed',a:[160,30],b:[260,180]}]},{walls:[{...walls[0],openings:[{kind:'window',from:300,to:410}]},...walls.slice(1)]}])assert.throws(()=>resolveFloorplan({...plan,...patch}));
});

test('path, opening segment, sill, height and sliding motion survive conversion',()=>{
 const {candidate,trace,segments}=resolveFloorplan({...plan,levelHeight:3,walls:[
  {path:[[5,305],[5,5],[405,5]],width:10,openings:[
    {kind:'window',from:40,to:80,sill:.6,height:1.6},
    {kind:'door',segment:1,from:30,to:180,motion:'sliding'}]},
  walls[2],{...walls[3],height:1.1}]});
 const [wall,window,door]=candidate.elements;
 assert.equal(wall.path.length,3);
 assert.equal(wall.height,3);
 assert.equal(window.sill,.6);
 assert.equal(door.segment,1);
 assert.equal(trace[door.id].motion,'sliding');
 assert.equal(trace[door.id].swing,undefined);
 assert.equal(segments.length,4);
 assert.equal(candidate.elements[4].height,1.1);
});
test('legacy arc, slider and bay markers reproduce a single parapet and raised bay',()=>{
 const {candidate,trace}=resolveFloorplan({...plan,walls:[
   {...walls[0],role:'slider',openings:[{kind:'door',from:40,to:140}]},walls[1],walls[2],walls[4],
   {a:[5,305],b:[105,310],width:10,role:'arc'},{a:[105,310],b:[405,305],width:10,role:'arc'}
 ]});
 const arc=candidate.elements.find(e=>e.height===1.1);
 assert.equal(arc.path.length,3);
 assert.equal(trace[arc.id].refs.length,2);
 assert.equal(trace[candidate.elements[1].id].motion,'sliding');
 const bay=resolveFloorplan({...plan,walls:walls.slice(0,4).map((w,i)=>i===0?w:{...w,role:'bay'})});
 assert.equal(bay.candidate.elements.find(e=>e.kind==='slab').position[1],.84);
});
