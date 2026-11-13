// Promoted from reviewed independent map-scatter candidate; see docs/components/LogicalScatter/provenance.md.
const DEFAULT={
  "formatVersion": 1,
  "design": {
    "colorMode": "system",
    "markerTone": "red",
    "customMarkerColors": {
      "light": "",
      "dark": ""
    },
    "lightColors": {
      "canvasColor": "#f7f8f4",
      "markerStrokeColor": "#ffffff",
      "countColor": "#ffffff",
      "countStrokeColor": "#17372a",
      "selectedStrokeColor": "#17372a"
    },
    "darkColors": {
      "canvasColor": "#15181A",
      "markerStrokeColor": "#2A2A2A",
      "countColor": "#FFFFFF",
      "countStrokeColor": "#15181A",
      "selectedStrokeColor": "#FFFFFF"
    },
    "markerStrokeWidth": 1.5,
    "pointRadius": 3.4,
    "clusterPinWidth": 24,
    "clusterDistance": 28,
    "minClusterCount": 9,
    "countFontFamily": "",
    "countFontSize": 16,
    "countFontWeight": 500,
    "countStrokeWidth": 0,
    "selectedStrokeWidth": 2
  },
  "project": {
    "mode": "demo",
    "seed": 20260909,
    "count": 650,
    "points": []
  },
  "view": {
    "zoom": 0.12
  },
  "performance": {
    "maxPixelRatio": 2,
    "maxPoints": 5000
  }
}
;
const CONTROLS=[
  {
    "pointer": "/design/markerStrokeWidth",
    "label": "标记描边宽度",
    "type": "number",
    "minimum": 0,
    "maximum": 5,
    "step": 0.5,
    "unit": "CSS px",
    "group": "style"
  },
  {
    "pointer": "/design/pointRadius",
    "label": "单点半径",
    "type": "number",
    "minimum": 2,
    "maximum": 8,
    "step": 0.2,
    "unit": "CSS px",
    "group": "style"
  },
  {
    "pointer": "/design/clusterPinWidth",
    "label": "聚合图钉宽度",
    "type": "number",
    "minimum": 16,
    "maximum": 40,
    "step": 1,
    "unit": "CSS px",
    "group": "style"
  },
  {
    "pointer": "/design/clusterDistance",
    "label": "局部聚合距离",
    "type": "number",
    "minimum": 12,
    "maximum": 60,
    "step": 1,
    "unit": "reference px → logical grid",
    "group": "style"
  },
  {
    "pointer": "/design/minClusterCount",
    "label": "最小聚合数量",
    "type": "number",
    "minimum": 3,
    "maximum": 16,
    "step": 1,
    "unit": "points",
    "group": "style"
  },
  {
    "pointer": "/design/countFontSize",
    "label": "数量字号",
    "type": "number",
    "minimum": 10,
    "maximum": 22,
    "step": 1,
    "unit": "CSS px",
    "group": "style"
  },
  {
    "pointer": "/design/countFontWeight",
    "label": "数量字重",
    "type": "number",
    "minimum": 400,
    "maximum": 900,
    "step": 100,
    "unit": "font weight",
    "group": "style"
  },
  {
    "pointer": "/design/countStrokeWidth",
    "label": "数量文字描边宽度",
    "type": "number",
    "minimum": 0,
    "maximum": 4,
    "step": 0.5,
    "unit": "CSS px",
    "group": "style"
  },
  {
    "pointer": "/design/selectedStrokeWidth",
    "label": "选中描边宽度",
    "type": "number",
    "minimum": 1,
    "maximum": 5,
    "step": 0.5,
    "unit": "CSS px",
    "group": "style"
  },
  {
    "pointer": "/design/colorMode",
    "label": "颜色模式",
    "type": "enum",
    "enum": [
      "system",
      "light",
      "dark"
    ],
    "unit": "enum",
    "group": "theme"
  },
  {
    "pointer": "/design/markerTone",
    "label": "标记语义色",
    "type": "enum",
    "enum": [
      "red",
      "green",
      "blue",
      "gray"
    ],
    "unit": "enum",
    "group": "theme"
  },
  {
    "pointer": "/design/countFontFamily",
    "label": "字体（留空继承）",
    "type": "string",
    "unit": "CSS font family",
    "group": "text"
  },
  {
    "pointer": "/design/customMarkerColors/light",
    "label": "light自定义标记色（留空语义色）",
    "type": "string",
    "unit": "#RRGGBB or empty",
    "group": "theme"
  },
  {
    "pointer": "/design/lightColors/canvasColor",
    "label": "浅色 · 背景颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  },
  {
    "pointer": "/design/lightColors/markerStrokeColor",
    "label": "浅色 · 标记描边颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  },
  {
    "pointer": "/design/lightColors/countColor",
    "label": "浅色 · 数量文字颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  },
  {
    "pointer": "/design/lightColors/countStrokeColor",
    "label": "浅色 · 数量描边颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  },
  {
    "pointer": "/design/lightColors/selectedStrokeColor",
    "label": "浅色 · 选中描边颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  },
  {
    "pointer": "/design/customMarkerColors/dark",
    "label": "dark自定义标记色（留空语义色）",
    "type": "string",
    "unit": "#RRGGBB or empty",
    "group": "theme"
  },
  {
    "pointer": "/design/darkColors/canvasColor",
    "label": "深色 · 背景颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  },
  {
    "pointer": "/design/darkColors/markerStrokeColor",
    "label": "深色 · 标记描边颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  },
  {
    "pointer": "/design/darkColors/countColor",
    "label": "深色 · 数量文字颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  },
  {
    "pointer": "/design/darkColors/countStrokeColor",
    "label": "深色 · 数量描边颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  },
  {
    "pointer": "/design/darkColors/selectedStrokeColor",
    "label": "深色 · 选中描边颜色",
    "type": "color",
    "unit": "sRGB",
    "group": "theme"
  }
];
export {DEFAULT,CONTROLS};
export const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export function check(ok,message){if(!ok)throw Error(message);}
export function get(o,path){return path.split('/').slice(1).reduce((v,k)=>v[k],o);}
export function set(o,path,value){const keys=path.split('/').slice(1),last=keys.pop();keys.reduce((v,k)=>v[k],o)[last]=value;}
const finite=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;
function shape(v,d){check(v&&typeof v==='object'&&!Array.isArray(v),'配置应为对象');check(canonical(Object.keys(v).sort())===canonical(Object.keys(d).sort()),'未知或缺失字段');for(const k of Object.keys(d))if(d[k]&&typeof d[k]==='object'&&!Array.isArray(d[k]))shape(v[k],d[k]);}
export function validate(value){const p=structuredClone(value);shape(p,DEFAULT);check(p.formatVersion===1,'参数版本不支持');for(const c of CONTROLS){const v=get(p,c.pointer);if(c.type==='number')check(finite(v,c.minimum,c.maximum)&&Math.abs((v-c.minimum)/c.step-Math.round((v-c.minimum)/c.step))<1e-7,'参数超界 '+c.label);else if(c.type==='enum')check(c.enum.includes(v),'枚举无效');else if(c.type==='color')check(/^#[0-9a-f]{6}$/i.test(v),'颜色无效');else check(typeof v==='string'&&v.length<=200,'文本无效');}for(const v of Object.values(p.design.customMarkerColors))check(v===''||/^#[0-9a-f]{6}$/i.test(v),'自定义颜色无效');check(!/[;{}]|url\(|var\(/i.test(p.design.countFontFamily),'字体必须为具体字体族');check(['demo','data'].includes(p.project.mode),'数据模式无效');check(Number.isInteger(p.project.seed)&&finite(p.project.seed,0,4294967295),'seed无效');check(Number.isInteger(p.project.count)&&finite(p.project.count,0,5000),'点数无效');check(p.performance.maxPoints===5000&&finite(p.performance.maxPixelRatio,1,2),'预算无效');check(finite(p.view.zoom,0,1),'缩放无效');check(Array.isArray(p.project.points)&&p.project.points.length<=5000,'数据过多');const ids=new Set();for(const point of p.project.points){check(point&&typeof point==='object'&&Object.keys(point).every(k=>['id','x','y','label'].includes(k)),'点结构无效');check(typeof point.id==='string'&&point.id.length>0&&point.id.length<=100&&!ids.has(point.id),'点ID无效或重复');ids.add(point.id);check(finite(point.x,0,1)&&finite(point.y,0,1),'坐标应为0–1');check(point.label===undefined||typeof point.label==='string'&&point.label.length<=200,'标签无效');}return p;}
