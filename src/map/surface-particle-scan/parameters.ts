export const defaults={enabled:false,centerX:78.3,centerZ:191.2,size:3.6,spacing:10,facadeDensity:1,maxPoints:12000,radius:720,period:8,width:32,opacity:.92,emission:1.2,color1:'#1FC7F5',color2:'#B2ECF5',color3:'#FFBA47',loop:true};
export type ScanOptions=Partial<typeof defaults>;
export interface Control {key:keyof typeof defaults;label:string;type:'range'|'checkbox'|'color';unit:string;min?:number;max?:number;step?:number}
export const controls:Control[]=[
 {key:'enabled',label:'显示扫光',type:'checkbox',unit:''},
 {key:'centerX',label:'扫描中心 · 东西',type:'range',unit:'米',min:-800,max:800,step:1},
 {key:'centerZ',label:'扫描中心 · 南北',type:'range',unit:'米',min:-800,max:800,step:1},
 {key:'color1',label:'尾部颜色',type:'color',unit:''},{key:'color2',label:'过渡颜色',type:'color',unit:''},{key:'color3',label:'前沿颜色',type:'color',unit:''},
 {key:'size',label:'粒子大小',type:'range',unit:'CSS像素',min:1,max:12,step:.1},
 {key:'spacing',label:'粒子间距',type:'range',unit:'米',min:4,max:40,step:1},
 {key:'facadeDensity',label:'楼面密度',type:'range',unit:'倍',min:.5,max:2,step:.05},
 {key:'maxPoints',label:'粒子预算',type:'range',unit:'个',min:1000,max:80000,step:1000},
 {key:'radius',label:'扫描半径',type:'range',unit:'米',min:100,max:3000,step:10},
 {key:'period',label:'扫描周期',type:'range',unit:'秒',min:3,max:24,step:.5},
 {key:'width',label:'扫描带宽',type:'range',unit:'米',min:8,max:120,step:1},
 {key:'emission',label:'发光强度',type:'range',unit:'倍',min:0,max:3,step:.1},
 {key:'opacity',label:'不透明度',type:'range',unit:'',min:0,max:1,step:.01},
 {key:'loop',label:'循环播放',type:'checkbox',unit:''}
];
export function normalize(value:ScanOptions={}){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!Object.prototype.hasOwnProperty.call(defaults,k)))throw Error('未知扫光参数');
 const next={...defaults,...value};
 for(const c of controls){const v=next[c.key];if(c.type==='checkbox'&&typeof v!=='boolean')throw Error(c.label+'须为布尔值');if(c.type==='color'&&(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v)))throw Error('颜色格式无效');if(c.type==='range'){const n=typeof v==='number'&&Number.isFinite(v)?v:defaults[c.key] as number;(next as unknown as Record<string,unknown>)[c.key]=Math.min(c.max!,Math.max(c.min!,c.key==='maxPoints'?Math.round(n):n));}}
 return next;
}
