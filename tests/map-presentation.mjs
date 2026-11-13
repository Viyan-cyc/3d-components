import assert from 'node:assert/strict';
import ts from 'typescript';
import vm from 'node:vm';
import fs from 'node:fs';
// Real presentation code with deterministic map and theme provider boundaries.
const src=fs.readFileSync(new URL('../src/map/MapPresentation.ts',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'');
const context=vm.createContext({structuredClone,Map,Set,JSON,Error,MapExperience:class {themeValues(mode){return {building:mode==='dark'?'#222222':'#eeeeee',green:'#00aa00',road:'#999999',water:'#aaaaff',ground:'#ffffff'};}}});
vm.runInContext(ts.transpile(src,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None})+'\nglobalThis.Presentation=MapPresentation;',context);
const Presentation=context.Presentation;
class FakeMap {
 constructor(){this.layers=[{id:'custom_house',type:'fill',paint:{'fill-color':['get','color']},layout:{}},{id:'unmapped',type:'fill',paint:{'fill-color':'#123456'},layout:{}},{id:'heat',type:'heatmap',paint:{},layout:{}}];this.events=new Map();this.repaints=0;}
 getStyle(){return {layers:this.layers,sources:{}};}getLayer(id){return this.layers.find(l=>l.id===id);}getSource(){}
 on(e,fn){if(!this.events.has(e))this.events.set(e,new Set());this.events.get(e).add(fn);}off(e,fn){this.events.get(e)?.delete(fn);}emit(e){for(const fn of [...this.events.get(e)??[]])fn();}
 getPaintProperty(id,p){return this.getLayer(id).paint[p];}setPaintProperty(id,p,v){if(v===null)delete this.getLayer(id).paint[p];else this.getLayer(id).paint[p]=v;this.emit('styledata');}
 getLayoutProperty(id,p){return this.getLayer(id).layout[p];}setLayoutProperty(id,p,v){if(v===null)delete this.getLayer(id).layout[p];else this.getLayer(id).layout[p]=v;this.emit('styledata');}
 triggerRepaint(){this.repaints++;}
}
const m=new FakeMap(),mapping=[{category:'building',layerIds:['custom_house']}];
const p=new Presentation(m,{layerMapping:mapping});
assert.equal(m.getPaintProperty('custom_house','fill-color'),'#eeeeee');
p.updateSurface('building',{color:'#aabbcc',visible:false});p.setTheme('dark');
assert.equal(m.getPaintProperty('custom_house','fill-color'),'#aabbcc');assert.equal(m.getLayoutProperty('custom_house','visibility'),'none');
const snapshot=p.getState();snapshot.overrides.building.color='#000000';assert.equal(p.getState().overrides.building.color,'#aabbcc');
p.applyState({theme:'dark',view:'3d',pitch:45,overrides:{}});assert.equal(m.getPaintProperty('custom_house','fill-color'),'#222222');assert.equal(m.getLayoutProperty('custom_house','visibility'),'visible');
const before=JSON.stringify(p.getState());assert.throws(()=>p.updateSurface('building',{color:'bad'}));assert.equal(JSON.stringify(p.getState()),before);
p.applyState({theme:'light',view:'3d',pitch:45,overrides:{'building:area':{color:'#112233'}}});p.updateSurface('building',{color:'#445566'});assert.equal(m.getPaintProperty('custom_house','fill-color'),'#445566');
assert.equal(m.getPaintProperty('unmapped','fill-color'),'#123456');
m.emit('styledataloading');m.layers[0].paint['fill-color']='#abcdef';m.emit('styledata');assert.equal(m.getPaintProperty('custom_house','fill-color'),'#abcdef');m.emit('style.load');assert.equal(m.getPaintProperty('custom_house','fill-color'),'#445566');
p.dispose();p.dispose();assert.equal(m.getPaintProperty('custom_house','fill-color'),'#abcdef');assert([...m.events.values()].every(v=>!v.size));assert.throws(()=>p.setTheme('light'));
console.log('PASS explicit mapping, theme/override precedence, reset, snapshot isolation, validation, legacy children, reload, dispose');
