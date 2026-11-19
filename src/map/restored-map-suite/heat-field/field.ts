export interface HeatRecord {lng:number;lat:number;value:number}
export interface HeatOptions {origin:[number,number];cellSizeMeters:number;bins:number;colorMode:'two'|'five';colors:string[];sizeStart:number;sizeEnd:number;alphaStart:number;alphaEnd:number;breaks:number[];bandMode:'uniform'|'thresholds';threshold:number;colorBlur:number}
export const defaults:HeatOptions={origin:[121.49517,31.24194],cellSizeMeters:14,bins:5,colorMode:'five',colors:['#CCFEC2','#78EE95','#FFF05C','#FFAC4D','#FF5757'],sizeStart:11/14,sizeEnd:11/14,alphaStart:1,alphaEnd:1,breaks:[.45,.68,.73,.75],bandMode:'thresholds',threshold:.17,colorBlur:2.63};
export const EDGE_EPSILON=0.0001;
export function cellIndex(x:number){const nearest=Math.floor(x+.5);return Math.floor(Math.abs(x-nearest)<=EDGE_EPSILON?nearest:x);}
export function mercator(lng:number,lat:number):[number,number]{return [(lng+180)/360,(1-Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))/Math.PI)/2];}
export function lngLat(x:number,y:number):[number,number]{return [x*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI];}
export function normalize(p:Partial<HeatOptions>,base=defaults):HeatOptions{
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('参数须为对象');
 const o={...structuredClone(base),...structuredClone(p)};for(const k of Object.keys(p))if(!Object.hasOwn(defaults,k))throw Error('未知参数 '+k);
 if(!Array.isArray(o.origin)||o.origin.length!==2||!o.origin.every(Number.isFinite)||Math.abs(o.origin[0])>180||Math.abs(o.origin[1])>85)throw Error('非法原点');
 if(!Number.isInteger(o.bins)||o.bins<2||o.bins>256)throw Error('档数范围2–256');if(!Number.isFinite(o.cellSizeMeters)||o.cellSizeMeters<1||o.cellSizeMeters>10000)throw Error('间距范围1–10000米');
 for(const k of ['sizeStart','sizeEnd','alphaStart','alphaEnd'] as const)if(!Number.isFinite(o[k])||o[k]<0||o[k]>1)throw Error(k+'范围0–1');
 if(!['uniform','thresholds'].includes(o.bandMode))throw Error('分档模式无效');
 if(!Array.isArray(o.breaks)||o.breaks.length!==4||o.breaks.some((v,i)=>!Number.isFinite(v)||v<=0||v>=1||(i>0&&v<=o.breaks[i-1])))throw Error('需要四个严格递增的0–1分界');
 if(o.bandMode==='thresholds'&&o.bins!==5)throw Error('阈值模式固定五档');
 if(!Number.isFinite(o.threshold)||o.threshold<0||o.threshold>1||!Number.isFinite(o.colorBlur)||o.colorBlur<0||o.colorBlur>10)throw Error('阈值0–1，虚化标准差0–10单元');

 if(!['two','five'].includes(o.colorMode)||!Array.isArray(o.colors)||o.colors.length!==5||o.colors.some(c=>typeof c!=='string'||!/^#[\da-f]{6}$/i.test(c)))throw Error('需要五个有效颜色节点');return o;
}
export function band(value:number,o:HeatOptions){const index=o.bandMode==='thresholds'?o.breaks.filter(v=>value/255>=v).length:Math.min(o.bins-1,Math.floor(value*o.bins/256)),t=index/(o.bins-1),nodes=o.colorMode==='two'?[o.colors[0],o.colors[4]]:o.colors,a=Math.min(nodes.length-2,Math.floor(t*(nodes.length-1))),f=t*(nodes.length-1)-a;const rgb=[0,1,2].map(i=>Math.round(parseInt(nodes[a].slice(1+i*2,3+i*2),16)*(1-f)+parseInt(nodes[a+1].slice(1+i*2,3+i*2),16)*f));return {index,t,rgb,color:'#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join(''),size:o.sizeStart+(o.sizeEnd-o.sizeStart)*t,alpha:o.alphaStart+(o.alphaEnd-o.alphaStart)*t};}
export interface Cell {x:number;y:number;value:number;style:ReturnType<typeof band>}
export interface FieldSnapshot {version:number;width:number;height:number;bounds:[number,number,number,number];step:number;cells:Cell[];pixels:Uint8Array}
/** Canonical RGB + validity. Listeners stage synchronous updates; failures roll back and notify everyone. */
export class HeatField {
 private options:HeatOptions;private records:HeatRecord[]=[];private listeners=new Set<()=>void>();private dead=false;private committing=false;private snapshot:FieldSnapshot;
 constructor(options:Partial<HeatOptions>={}){this.options=normalize(options);this.snapshot=this.build([],this.options,0);}
 private build(records:HeatRecord[],o:HeatOptions,version:number):FieldSnapshot{
  const origin=mercator(...o.origin),step=o.cellSizeMeters/(40075016.68557849*Math.cos(o.origin[1]*Math.PI/180)),seen=new Set<string>();let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  const cells=records.map(r=>{if(!r||![r.lng,r.lat].every(Number.isFinite)||Math.abs(r.lng)>180||Math.abs(r.lat)>85||!Number.isInteger(r.value)||r.value<0||r.value>255)throw Error('记录须为合法经纬度及0–255整数');const p=mercator(r.lng,r.lat),x=cellIndex((p[0]-origin[0])/step),y=cellIndex((p[1]-origin[1])/step),key=x+':'+y;if(seen.has(key))throw Error('同单元重复数据 '+key);seen.add(key);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);return {x,y,value:r.value,style:band(r.value,o)};});
  if(!cells.length)minX=minY=maxX=maxY=0;const w=maxX-minX+1,h=maxY-minY+1;if(w>2048||h>2048||w*h>1048576)throw Error('热力纹理超限，请调整原点/间距/数据范围');
  const pixels=new Uint8Array(w*h*4);for(const c of cells)if(c.value/255>=o.threshold)pixels.set([...c.style.rgb,255],((c.y-minY)*w+c.x-minX)*4);
  blurColors(pixels,w,h,o.colorBlur);
  for(const c of cells){const i=((c.y-minY)*w+c.x-minX)*4;c.style.rgb=Array.from(pixels.slice(i,i+3));c.style.color='#'+c.style.rgb.map(v=>v.toString(16).padStart(2,'0')).join('');}
  return {version,width:w,height:h,bounds:[origin[0]+minX*step,origin[1]+minY*step,w*step,h*step],step,cells:cells.map(c=>({...c,x:c.x-minX,y:c.y-minY})),pixels};
 }
 private active(){if(this.dead)throw Error('HeatField已销毁');if(this.committing)throw Error('禁止订阅内重入更新');}
 private notify(){const errors:unknown[]=[];for(const fn of this.listeners)try{fn();}catch(e){errors.push(e);}return errors;}
 private commit(data:HeatRecord[],options:HeatOptions,next:FieldSnapshot,side?:{commit:()=>void;rollback:()=>void}){
  const old={data:this.records,options:this.options,snapshot:this.snapshot};this.committing=true;
  try{this.records=data;this.options=options;this.snapshot=next;const errors=this.notify();if(!errors.length&&side)try{side.commit();}catch(e){errors.push(e);}if(errors.length){this.records=old.data;this.options=old.options;this.snapshot=old.snapshot;if(side)try{side.rollback();}catch(e){errors.push(e);}const recovery=this.notify();throw new AggregateError([...errors,...recovery],'热力更新失败，场已回滚；消费者恢复失败时保留重试');}}
  finally{this.committing=false;}
 }
 setData(records:readonly HeatRecord[]){this.active();if(!Array.isArray(records)||records.length>100000)throw Error('数据需为至多100000条数组');const data=records.map(r=>({...r}));this.commit(data,this.options,this.build(data,this.options,this.snapshot.version+1));}
 validateOptions(p:Partial<HeatOptions>){this.active();const options=normalize(p,this.options);this.build(this.records,options,this.snapshot.version+1);return options;}
 setOptions(p:Partial<HeatOptions>,side?:{commit:()=>void;rollback:()=>void}){this.active();const options=normalize(p,this.options);this.commit(this.records,options,this.build(this.records,options,this.snapshot.version+1),side);}
 getOptions(){return structuredClone(this.options);}
 getSnapshot(){return structuredClone(this.snapshot);}
 subscribe(fn:()=>void){this.active();this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
 sample(x:number,y:number){const s=this.snapshot,cx=cellIndex((x-s.bounds[0])/s.step),cy=cellIndex((y-s.bounds[1])/s.step);if(cx<0||cy<0||cx>=s.width||cy>=s.height)return null;const i=(cy*s.width+cx)*4;return s.pixels[i+3]?Array.from(s.pixels.slice(i,i+3)):null;}
 dispose(){if(this.dead)return;this.dead=true;this.listeners.clear();this.records=[];this.snapshot=this.build([],this.options,this.snapshot.version+1);}
}

// Discrete, mask-normalized Gaussian color smoothing. Never creates new valid cells.
function blurColors(pixels:Uint8Array,w:number,h:number,sigma:number){
 if(sigma===0)return;const radius=Math.ceil(sigma*3),kernel=Array.from({length:radius*2+1},(_,i)=>Math.exp(-((i-radius)**2)/(2*sigma*sigma))),a=new Float32Array(pixels.length),b=new Float32Array(pixels.length);
 for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]){a[i]=pixels[i];a[i+1]=pixels[i+1];a[i+2]=pixels[i+2];a[i+3]=1;}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let d=-radius;d<=radius;d++){const xx=x+d;if(xx<0||xx>=w)continue;const from=(y*w+xx)*4,to=(y*w+x)*4,k=kernel[d+radius];for(let c=0;c<4;c++)b[to+c]+=a[from+c]*k;}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const to=(y*w+x)*4;if(!pixels[to+3])continue;const sum=[0,0,0,0];for(let d=-radius;d<=radius;d++){const yy=y+d;if(yy<0||yy>=h)continue;const from=(yy*w+x)*4,k=kernel[d+radius];for(let c=0;c<4;c++)sum[c]+=b[from+c]*k;}for(let c=0;c<3;c++)pixels[to+c]=Math.round(sum[c]/sum[3]);}
}
