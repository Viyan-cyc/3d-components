import {normalize,palette,type ScatterOptions,type ScatterPatch} from './parameters';
import {validateData,cluster,spread,PIN_PATH,type ScatterPoint,type Marker} from './model';
export {defaults,controls,normalize,palette} from './parameters';
export type {ScatterOptions,ScatterPatch,Palette} from './parameters';
export type {ScatterPoint} from './model';
/** Logical-coordinate canvas layer. Owns canvas, listeners, observer and one RAF. No storage or samples. */
export class LogicalScatter {
 readonly canvas:HTMLCanvasElement;
 private ctx:CanvasRenderingContext2D;private options:ScatterOptions;private points:ScatterPoint[]=[];private markers:Marker[]=[];
 private target=0.12;private current=0.12;private width=1;private height=1;private frame=0;private disposed=false;private path=new Path2D(PIN_PATH);
 private selected:string|null=null;private hovered:string|null=null;private positions=new Map<string,{x:number;y:number}>();
 private system=matchMedia('(prefers-color-scheme: dark)');private motion=matchMedia('(prefers-reduced-motion: reduce)');private observer:ResizeObserver;
 private cleanups:(()=>void)[]=[];private touches=new Map<number,{x:number;y:number}>();private pinch=0;private lastTap=0;private down:{x:number;y:number}|null=null;
 constructor(host:HTMLElement,options:ScatterPatch={},data:readonly ScatterPoint[]=[]){
  this.options=normalize(options);this.points=validateData(data);
  this.canvas=document.createElement('canvas');this.canvas.tabIndex=0;this.canvas.setAttribute('role','img');this.canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none;font:inherit;outline-offset:-3px';
  const ctx=this.canvas.getContext('2d');if(!ctx)throw Error('Canvas 2D不可用');this.ctx=ctx;host.append(this.canvas);
  this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.listen(window,'resize',()=>this.resize());
  this.listen(this.system,'change',()=>{if(this.options.colorMode==='system')this.schedule();});this.listen(this.motion,'change',()=>this.schedule());
  this.listen(this.canvas,'wheel',(event:Event)=>{const e=event as WheelEvent;e.preventDefault();this.setZoom(this.target+(e.deltaY<0?0.16:-0.16));},{passive:false});
  this.listen(this.canvas,'dblclick',(e:Event)=>{e.preventDefault();this.setZoom(this.target+0.16);});
  this.listen(this.canvas,'keydown',(event:Event)=>{const e=event as KeyboardEvent;const up=['+','=','ArrowUp'],dn=['-','ArrowDown'];if(up.includes(e.key)||dn.includes(e.key)){e.preventDefault();this.setZoom(this.target+(up.includes(e.key)?0.16:-0.16));}else if(e.key==='Home'){e.preventDefault();this.setZoom(0.12);}else if(e.key==='Escape')this.select(null);else if(['ArrowLeft','ArrowRight','Enter',' '].includes(e.key)){e.preventDefault();const i=this.points.findIndex(p=>p.id===this.selected);this.select(this.points[(i+(e.key==='ArrowLeft'?-1:1)+this.points.length)%this.points.length]?.id??null);}});
  this.listen(this.canvas,'pointerdown',(event:Event)=>{const e=event as PointerEvent;this.canvas.focus();this.canvas.setPointerCapture(e.pointerId);this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY});this.down={x:e.clientX,y:e.clientY};this.pinch=this.distance();});
  this.listen(this.canvas,'pointermove',(event:Event)=>{const e=event as PointerEvent;if(this.touches.has(e.pointerId)){this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY});const d=this.distance();if(d&&this.pinch)this.setZoom(this.target+(d-this.pinch)/400);this.pinch=d;}else{const m=this.hit(e.clientX,e.clientY);if(this.hovered!==(m?.key??null)){this.hovered=m?.key??null;this.schedule();}}});
  this.listen(this.canvas,'pointerup',(event:Event)=>{const e=event as PointerEvent;const isTap=this.touches.size===1&&this.down&&Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y)<5;this.touches.delete(e.pointerId);this.pinch=0;this.down=null;if(isTap){const hit=this.hit(e.clientX,e.clientY);this.select(hit?.ids[0]??null);if(e.pointerType==='touch'){const t=performance.now();if(this.lastTap>0&&t-this.lastTap<300)this.setZoom(this.target+0.16);this.lastTap=t;}}});
  this.listen(this.canvas,'pointercancel',()=>{this.touches.clear();this.down=null;this.pinch=0;});this.listen(this.canvas,'pointerleave',()=>{this.hovered=null;this.schedule();});
  void document.fonts.ready.then(()=>this.schedule());this.recluster();this.resize();
 }
 private listen(target:EventTarget,event:string,handler:EventListener,options?:AddEventListenerOptions){target.addEventListener(event,handler,options);this.cleanups.push(()=>target.removeEventListener(event,handler,options));}
 private active(){if(this.disposed)throw Error('组件已销毁');}
 private distance(){const p=[...this.touches.values()];return p.length===2?Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y):0;}
 private recluster(){this.markers=cluster(this.points,this.target,this.options.clusterDistance,this.options.minClusterCount);this.label();}
 private label(){const p=this.points.find(p=>p.id===this.selected);this.canvas.setAttribute('aria-label',`逻辑散点，${this.points.length}个点。方向上下或加减缩放，左右选择，Home复位，Escape取消。${p?'已选 '+(p.label??p.id):''}`);}
 setData(data:readonly ScatterPoint[]){this.active();const next=validateData(data);this.points=next;if(!next.some(p=>p.id===this.selected))this.selected=null;this.recluster();this.schedule();}
 setOptions(patch:ScatterPatch){this.active();const next=normalize(patch,this.options);const regroup=next.clusterDistance!==this.options.clusterDistance||next.minClusterCount!==this.options.minClusterCount;this.options=next;if(regroup)this.recluster();this.schedule();}
 getOptions(){return structuredClone(this.options);}
 setZoom(value:number){this.active();if(!Number.isFinite(value))throw Error('缩放须为有限数值');this.target=Math.max(0,Math.min(1,value));this.recluster();this.schedule();}
 select(id:string|null){this.active();if(id!==null&&!this.points.some(p=>p.id===id))throw Error('选择ID不存在');this.selected=id;this.label();this.schedule();}
 getState(){return {zoomTarget:this.target,zoomCurrent:this.current,selectedId:this.selected,pointCount:this.points.length,width:this.width,height:this.height,dpr:Math.min(devicePixelRatio||1,2),markers:structuredClone(this.markers),pendingFrame:!!this.frame,disposed:this.disposed};}
 resize(){if(this.disposed)return;const r=this.canvas.parentElement!.getBoundingClientRect();this.width=Math.max(1,r.width);this.height=Math.max(1,r.height);const dpr=Math.min(devicePixelRatio||1,2);this.canvas.width=Math.round(this.width*dpr);this.canvas.height=Math.round(this.height*dpr);this.schedule();}
 private schedule(){if(this.disposed||this.frame)return;this.frame=requestAnimationFrame(()=>{this.frame=0;this.current=this.motion.matches?this.target:this.current+(this.target-this.current)*0.14;if(Math.abs(this.current-this.target)<0.0001)this.current=this.target;this.draw();if(this.current!==this.target)this.schedule();});}
 private hit(x:number,y:number){const r=this.canvas.getBoundingClientRect();return [...this.markers].reverse().find(m=>{const p=this.positions.get(m.key);return p&&Math.hypot(x-r.left-p.x,y-r.top-p.y)<(m.ids.length>1?this.options.clusterPinWidth/2+6:Math.max(10,this.options.pointRadius+6));});}
 private draw(){const c=this.ctx,o=this.options,p=palette(o,this.system.matches),dpr=Math.min(devicePixelRatio||1,2);c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,this.width,this.height);c.fillStyle=p.canvasColor;c.fillRect(0,0,this.width,this.height);const family=o.countFontFamily||getComputedStyle(this.canvas).fontFamily||getComputedStyle(document.body).fontFamily||'sans-serif';
  const selected=(m:Marker)=>!!this.selected&&m.ids.includes(this.selected);const sorted=[...this.markers].sort((a,b)=>Number(selected(a)||a.key===this.hovered)-Number(selected(b)||b.key===this.hovered));this.positions.clear();
  for(const m of sorted){const x=this.width/2+(m.x-0.5)*this.width*spread(this.current),y=this.height/2+(m.y-0.5)*this.height*spread(this.current);this.positions.set(m.key,{x,y});c.fillStyle=p.markerColor;c.strokeStyle=selected(m)?p.selectedStrokeColor:p.markerStrokeColor;const stroke=selected(m)?o.selectedStrokeWidth:o.markerStrokeWidth;c.lineWidth=stroke;
   if(m.ids.length===1){c.beginPath();c.arc(x,y,o.pointRadius,0,Math.PI*2);c.fill();if(stroke)c.stroke();}
   else{const scale=o.clusterPinWidth/24;c.save();c.translate(x-o.clusterPinWidth/2,y-o.clusterPinWidth/2);c.scale(scale,scale);c.lineWidth=stroke/scale;c.fill(this.path);if(stroke)c.stroke(this.path);c.restore();const text=String(m.ids.length);c.font=`${o.countFontWeight} ${o.countFontSize*(text.length>=3?0.82:1)}px ${family}`;c.textAlign='center';c.textBaseline='middle';c.fontKerning='normal';if(o.countStrokeWidth){c.strokeStyle=p.countStrokeColor;c.lineWidth=o.countStrokeWidth;c.strokeText(text,x,y+0.5);}c.fillStyle=p.countColor;c.fillText(text,x,y+0.5);}
  }
 }
 dispose(){if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.frame);this.frame=0;this.observer.disconnect();this.cleanups.forEach(fn=>fn());this.cleanups=[];this.touches.clear();this.positions.clear();this.points=[];this.markers=[];this.canvas.remove();}
}
