const defaults={
  "formatVersion": 1,
  "componentId": "map-heatmap",
  "design": {
    "displayMode": "reference",
    "blankThreshold": 0.02,
    "colors": [
      "#8DD25B",
      "#8DD25B",
      "#FCD72E",
      "#F69E39",
      "#E62D33"
    ],
    "opacities": [
      0.4,
      0.75,
      1,
      1,
      1
    ],
    "blurMultipliers": [
      1,
      1,
      1,
      1,
      1
    ],
    "ranges": [
      100,
      75,
      50,
      28,
      7
    ],
    "radiusScale": 1,
    "intensity": 1,
    "opacity": 1,
    "scaleBlurWithSurfaceArea": true,
    "valueRange": [
      0,
      104
    ],
    "renderMode": "source"
  },
  "data": {
    "policy": "demo",
    "availability": "missing",
    "records": [],
    "target": "shanghai",
    "provenance": "provided"
  },
  "view": {
    "center": [
      121.5,
      31.18
    ],
    "zoom": 11,
    "bearing": 0,
    "pitch": 0,
    "theme": "light"
  }
}
;
export const DEFAULT=defaults;
export function check(ok,message){if(!ok)throw Error(message);}
export function canonical(v){return JSON.stringify(sort(v));}function sort(v){return Array.isArray(v)?v.map(sort):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])])):v;}
function shape(v,keys,name){check(v&&typeof v==='object'&&!Array.isArray(v)&&canonical(Object.keys(v).sort())===canonical(keys.sort()),name+'字段无效');}
function num(v,a,b,name){check(typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b,name+'超出范围');}
function list(v,n,fn){check(Array.isArray(v)&&v.length===n,'数组长度无效');v.forEach(fn);}
export function validate(input){const p=structuredClone(input);shape(p,['formatVersion','componentId','design','data','view'],'preset');check(p.formatVersion===1&&p.componentId==='map-heatmap','参数版本/组件不兼容');const d=p.design;shape(d,['renderMode','displayMode','blankThreshold','colors','opacities','blurMultipliers','ranges','radiusScale','intensity','opacity','scaleBlurWithSurfaceArea','valueRange'],'design');check(['source','physical'].includes(d.renderMode),'渲染模式无效');if(d.renderMode==='source')check(canonical(d.ranges)===canonical([100,75,50,28,7]),'来源模式范围固定；请切换物理模式编辑空间范围');check(['transparent','reference'].includes(d.displayMode),'显示模式无效');num(d.blankThreshold,.001,.24,'透明阈值');list(d.colors,5,v=>check(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v),'颜色无效'));list(d.opacities,5,v=>num(v,0,1,'alpha'));list(d.blurMultipliers,5,v=>num(v,0,2,'虚化'));list(d.ranges,5,v=>num(v,0,100,'范围'));num(d.radiusScale,.4,4,'半径');num(d.intensity,.2,2,'强度');num(d.opacity,0,1,'透明度');check(typeof d.scaleBlurWithSurfaceArea==='boolean','面积开关无效');list(d.valueRange,2,v=>num(v,0,1e12,'标尺'));check(d.valueRange[1]>d.valueRange[0],'标尺上界必须大于下界');shape(p.data,['policy','availability','records','target','provenance'],'data');check(['provided','test-fixture'].includes(p.data.provenance),'数据来源类别无效');check(['demo','source-fallback','empty'].includes(p.data.policy),'数据策略无效');check(['missing','available','unavailable'].includes(p.data.availability),'可用状态无效');check(['shanghai','beijing'].includes(p.data.target),'目标区域无效');check(Array.isArray(p.data.records)&&p.data.records.length<=10000,'记录数无效');check(JSON.stringify(p.data.records).length<2000000,'记录过大');shape(p.view,['center','zoom','bearing','pitch','theme'],'view');list(p.view.center,2,(v,i)=>num(v,i?-85:-180,i?85:180,'中心'));num(p.view.zoom,3,20,'zoom');num(p.view.bearing,-180,180,'bearing');num(p.view.pitch,0,60,'pitch');check(['light','dark'].includes(p.view.theme),'主题无效');return p;}
