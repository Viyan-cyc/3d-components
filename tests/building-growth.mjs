import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {createPropertyExpression,latest} from '@maplibre/maplibre-gl-style-spec';
import {patchMapLibre} from '../scripts/adapters/patch-maplibre.mjs';
const dir=mkdtempSync(join(tmpdir(),'building-growth-'));
try {
 const out=join(dir,'engine.mjs');
 await build({entryPoints:['src/map/restored-map-suite/map-experience/source-engine.js'],bundle:true,platform:'node',format:'esm',outfile:out});
 const {createSourceEngine}=await import(pathToFileURL(out));
 const engine=createSourceEngine({parameters:{}},{});
 const spec=latest['paint_fill-extrusion']['fill-extrusion-height'];
 const feature={type:3,properties:{height:100}};
 const old=['interpolate',['cubic-bezier',.22,.61,.36,1],['zoom'],15,['*',['get','height'],.5,.08],16.35,['*',['get','height'],.5]];
 const oldExpr=createPropertyExpression(old,spec).value;
 // Reproduce the renderer's composite tile binder (bucket z/z+1 + clamped interpolation).
 const tileHeight=(e,z,tileZ)=>{const a=e.evaluate({zoom:tileZ},feature),b=e.evaluate({zoom:tileZ+1},feature),t=Math.max(0,Math.min(1,e.interpolationFactor(z,tileZ,tileZ+1)));return a+(b-a)*t;};
 assert(Math.abs(tileHeight(oldExpr,15.5,15)-tileHeight(oldExpr,15.5,16))>5,'old cached tile heights diverge at one camera zoom');
 const result=createPropertyExpression(engine.buildingGrowthExpression(['get','height']),spec);assert.equal(result.result,'success');assert.equal(result.value.kind,'source');
 for(const z of [15,15.25,15.5,15.99,16,16.2,16.35,17]){
  const expected=50*engine.ordinaryBuildingGrowthScale(z);
  for(const tileZ of [14,15,16,17])assert.equal(result.value.evaluate({zoom:tileZ},feature)*engine.ordinaryBuildingGrowthScale(z),expected);
 }
 const input=readFileSync('node_modules/maplibre-gl/dist/maplibre-gl-dev.js','utf8');
 const patched=patchMapLibre(input);
 assert(patched.includes('base=max(0.0,base)*u_mapBuildingGrowth'));
 assert(patched.includes('height=max(0.0,height)*u_mapBuildingGrowth'));
 assert(patched.includes('u_mapBuildingGrowth:painter.style.map.__mapBuildingGrowth?.(layer.id)??1'));
 console.log('PASS reproduces mixed-zoom tile height divergence; source heights + shared growth stable across tile levels; shader scales roof and base, defaults to 1');
} finally {unlinkSync(join(dir,'engine.mjs'));rmdirSync(dir);}
