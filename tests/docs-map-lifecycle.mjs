import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=s=>ts.transpile(s,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None});
const tick=()=>new Promise(r=>setImmediate(r));
// Execute production navigation with controlled HTTP/module completion order.
const source=read('docs/main.ts');
const fn=source.slice(source.indexOf('async function showPage('),source.indexOf('\nfunction navigateTo')).replace('await import(`./components/${name}/demo.ts`)','await loadDemo(name)');
let resolveA,resolveModule;const mounts=[];
const page={querySelector:()=>({})};
const host={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>page,dispatchEvent(){},replaceChildren(){},append(){}};
const context=vm.createContext({host,AbortController,Event:class{},console,document:{querySelectorAll:()=>[],createElement:()=>({})},hljs:{highlightElement(){}},pageUrl:n=>n,hasDemo:()=>false,
 fetch:async n=>n==='A'?await new Promise(r=>resolveA=r):{ok:true,text:async()=>n},loadDemo:async n=>({initDemo(){mounts.push(n);return()=>{};}})});
vm.runInContext('let activePage="",navigation=0,pageRequest,activeDispose=null;'+compile(fn),context);
const a=vm.runInContext('showPage("A")',context);await vm.runInContext('showPage("B")',context);
resolveA({ok:true,text:async()=>'A'});await a;assert.equal(host.innerHTML,'B');
context.hasDemo=()=>true;context.fetch=async n=>({ok:true,text:async()=>n});
context.loadDemo=async n=>n==='C'?await new Promise(r=>resolveModule=r):{initDemo(){mounts.push(n);return()=>{};}};
const c=vm.runInContext('showPage("C")',context);await tick();await vm.runInContext('showPage("D")',context);
resolveModule({initDemo(){mounts.push('C');}});await c;assert.deepEqual(mounts,['D']);
console.log('PASS stale HTTP response and stale demo import cannot replace current page');
// Execute the real MapRuntime; replace only MapLibre/WebGL boundary.
const maps=[];const timers=new Set();
class FakeMap {
 constructor(){this.events=new Map();this.layers=new Map();this.removed=0;maps.push(this);}
 on(n,f){if(!this.events.has(n))this.events.set(n,new Set());this.events.get(n).add(f);}
 once(n,f){this.on(n,f);}
 off(n,f){this.events.get(n)?.delete(f);}
 emit(n,event){for(const f of [...(this.events.get(n)??[])])f(event);}
 remove(){this.removed++;}
 setProjection(){}
 getLayer(id){return this.layers.get(id);}
 addLayer(layer){this.layers.set(layer.id,layer);layer.onAdd(this,{});}
 triggerRepaint(){}
}
const dom={createElement:()=>({style:{},remove(){this.removed=true;}})};
const runtimeContext=vm.createContext({THREE,document:dom,DOMException,console,
 setTimeout:(fn,ms)=>{const t=setTimeout(fn,ms);timers.add(t);return t;},clearTimeout:t=>{timers.delete(t);clearTimeout(t);},
 maplibregl:{Map:FakeMap,MercatorCoordinate:{fromLngLat:()=>({x:0,y:0,z:0,meterInMercatorCoordinateUnits:()=>1})}}});
const runtimeSource=read('src/map/MapRuntime.ts').replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'');
vm.runInContext(compile(runtimeSource)+'\nglobalThis.Runtime=MapRuntime;',runtimeContext);
const Runtime=runtimeContext.Runtime, options={host:{appendChild(){}},style:'test',origin:[0,0],loadTimeoutMs:1000};
const pre=new AbortController();pre.abort();await assert.rejects(Runtime.create({...options,signal:pre.signal}),{name:'AbortError'});assert.equal(maps.length,0);
const controller=new AbortController();const pending=Runtime.create({...options,signal:controller.signal});const rejected=assert.rejects(pending,{name:'AbortError'});
controller.abort();assert.equal(maps[0].removed,1,'release synchronously on abort');await rejected;assert.equal(maps[0].removed,1);assert.equal(timers.size,0);assert([...maps[0].events.values()].every(s=>!s.size));
const good=new AbortController();const success=Runtime.create({...options,signal:good.signal});maps[1].emit('load');const runtime=await success;good.abort();assert.equal(maps[1].removed,0);maps[1].layers.clear();maps[1].emit('style.load');assert(maps[1].getLayer('a3d-models'),'restore custom layer after style reload');runtime.dispose();runtime.dispose();assert.equal(maps[1].removed,1);
const failed=Runtime.create(options);const failure=assert.rejects(failed,/fixture error/);maps[2].emit('error',{error:new Error('fixture error')});await failure;assert.equal(maps[2].removed,1);assert.equal(timers.size,0);
console.log('PASS pre-abort, immediate loading cancellation, listener/timer cleanup, success/dispose, load error');
// The actual demo teardown must forward cancellation to MapRuntime.
const demoContext=vm.createContext({document:dom,AbortController,MapRuntime:Runtime,console});
const demoSource=read('docs/shared/map-demo.ts').replace(/^import .*;\r?\n/gm,'').replace('export function mapDemo','function mapDemo');
vm.runInContext(compile(demoSource),demoContext);
demoContext.canvas={replaceWith(){}};demoContext.ctrl={innerHTML:''};
// Add the DOM method used by MapRuntime's constructor.
dom.createElement=()=>({style:{},appendChild(){},remove(){}});
const cleanup=vm.runInContext('mapDemo(canvas,ctrl,"scatter")',demoContext);const last=maps.at(-1);cleanup();assert.equal(last.removed,1);await tick();assert.equal(timers.size,0);
console.log('PASS switching away from loading demo cancels and releases its map');
