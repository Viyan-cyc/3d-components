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
