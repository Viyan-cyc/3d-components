import assert from 'node:assert/strict';
import ts from 'typescript';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../src/map/surface-scan.ts',import.meta.url),'utf8');
const api=await import('data:text/javascript;base64,'+Buffer.from(ts.transpile(source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022})).toString('base64'));
const {sampleScanSurfaces:sample,normalizeScanOptions:normalize}=api;
const building={id:'b',bottom:10,top:60,rings:[[[-40,-40],[40,-40],[40,40],[-40,40]],[[-15,-15],[15,-15],[15,15],[-15,15]]]};
const options={radius:100,spacing:5,count:12000};
const a=sample([building],options),b=sample([building],options);
assert.deepEqual(a.positions,b.positions);assert(a.count<=12000);let roofs=0,walls=0;
for(let i=0;i<a.count;i++){const [x,y,z]=a.positions.slice(i*3,i*3+3);if(a.kinds[i]){assert(y>=10&&y<=60);if(a.normals[i*3+1]===1){roofs++;assert(!(x>-15&&x<15&&z>-15&&z<15));}else walls++;}}
assert(roofs>0&&walls>0);
const capped=sample([building],{radius:1000,spacing:1,count:1000});assert(capped.count<=1000);assert(capped.effectiveSpacing>1);
assert.throws(()=>sample([building,building],options));assert.throws(()=>sample([{...building,top:NaN}],options));
for(const bad of [{period:0},{center:[NaN,0]},{stops:[0,0,100]},{colors:['bad']},{count:1000.5}])assert.throws(()=>normalize(bad));
assert.equal(normalize({onStatus:()=>{}}).enabled,false);
const started=performance.now();for(let i=0;i<10;i++)sample([building],options);
console.log(JSON.stringify({result:'PASS',checks:['holes','bottom height','budget','determinism','invalid input','extra callback'],count:a.count,meanSampleMs:(performance.now()-started)/10,node:process.version,platform:process.platform}));
