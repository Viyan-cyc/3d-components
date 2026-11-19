export type Mode='system'|'light'|'dark';
export type Tone='red'|'green'|'blue'|'gray';
export interface Palette {canvasColor:string;markerStrokeColor:string;countColor:string;countStrokeColor:string;selectedStrokeColor:string}
export interface ScatterOptions {colorMode:Mode;markerTone:Tone;customMarkerColors:Partial<Record<'light'|'dark',string>>;lightColors:Palette;darkColors:Palette;pointRadius:number;clusterPinWidth:number;clusterDistance:number;minClusterCount:number;markerStrokeWidth:number;countFontFamily:string;countFontSize:number;countFontWeight:number;countStrokeWidth:number;selectedStrokeWidth:number}
export type ScatterPatch=Partial<Omit<ScatterOptions,'lightColors'|'darkColors'>>&{lightColors?:Partial<Palette>;darkColors?:Partial<Palette>};
export const tones={light:{red:'#E12128',green:'#09AA71',blue:'#2070F3',gray:'#939393'},dark:{red:'#E7434A',green:'#36C18D',blue:'#2070F3',gray:'#AEAEAE'}};
export const defaults:ScatterOptions={colorMode:'system',markerTone:'red',customMarkerColors:{},lightColors:{canvasColor:'#f7f8f4',markerStrokeColor:'#ffffff',countColor:'#ffffff',countStrokeColor:'#17372a',selectedStrokeColor:'#17372a'},darkColors:{canvasColor:'#15181A',markerStrokeColor:'#2A2A2A',countColor:'#FFFFFF',countStrokeColor:'#15181A',selectedStrokeColor:'#FFFFFF'},pointRadius:3.4,clusterPinWidth:24,clusterDistance:28,minClusterCount:9,markerStrokeWidth:1.5,countFontFamily:'',countFontSize:16,countFontWeight:500,countStrokeWidth:0,selectedStrokeWidth:2};
export const controls={pointRadius:['普通点半径',2,8,0.2,'px'],clusterPinWidth:['图钉宽度',16,40,1,'px'],clusterDistance:['聚合距离',12,60,1,'px'],minClusterCount:['最小聚合数量',3,16,1,'个'],markerStrokeWidth:['标记描边',0,5,0.5,'px'],countFontSize:['数量字号',10,22,1,'px'],countFontWeight:['数量字重',400,900,100,''],countStrokeWidth:['文字描边',0,4,0.5,'px'],selectedStrokeWidth:['选中描边',1,5,0.5,'px']} as const;
export function object(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==='object'&&!Array.isArray(v);}
export function color(v:unknown):v is string{return typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);}
export function normalize(patch:ScatterPatch={},base:ScatterOptions=defaults):ScatterOptions{
 if(!object(patch))throw Error('参数必须为对象');const out=structuredClone(base);
 for(const [key,value] of Object.entries(patch)){
  if(!Object.hasOwn(defaults,key))throw Error('未知参数 '+key);
  if(key==='lightColors'||key==='darkColors'){if(!object(value))throw Error('调色板必须为对象');for(const [k,v] of Object.entries(value)){if(!Object.hasOwn(out[key],k)||!color(v))throw Error('非法颜色 '+k);out[key][k as keyof Palette]=v;}}
  else if(key==='customMarkerColors'){if(!object(value)||Object.entries(value).some(([k,v])=>!['light','dark'].includes(k)||!color(v)))throw Error('非法自定义色');const colors:Partial<Record<'light'|'dark',string>>={};for(const [mode,v] of Object.entries(value)){if((mode!=='light'&&mode!=='dark')||!color(v))throw Error('非法自定义色');colors[mode]=v;}out.customMarkerColors=colors;}
  else if(key==='colorMode'){if(!['system','light','dark'].includes(value as string))throw Error('非法主题');out.colorMode=value as Mode;}
  else if(key==='markerTone'){if(!['red','green','blue','gray'].includes(value as string))throw Error('非法语义色');out.markerTone=value as Tone;}
  else if(key==='countFontFamily'){if(typeof value!=='string'||value.length>200||/[;{}\n\r]/.test(value)||value.includes('var('))throw Error('字体须为已解析名称');out.countFontFamily=value;}
  else{const c=controls[key as keyof typeof controls];const n=typeof value==='number'&&Number.isFinite(value)?value:defaults[key as keyof typeof controls];(out as unknown as Record<string,unknown>)[key]=Math.min(c[2],Math.max(c[1],key==='minClusterCount'?Math.round(n):n));}
 }return out;
}
export function palette(o:ScatterOptions,systemDark=false){const mode=o.colorMode==='system'?(systemDark?'dark':'light'):o.colorMode;return {...o[mode==='dark'?'darkColors':'lightColors'],markerColor:o.customMarkerColors[mode]??tones[mode][o.markerTone]};}
