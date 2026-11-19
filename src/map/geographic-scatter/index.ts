import {normalize as normalizeLogicalScatterOptions, type ScatterPatch} from '../restored-map-suite/logical-scatter/parameters';
import type {Map as LibreMap, MapMouseEvent} from 'maplibre-gl';

export interface GeographicPoint {id:string;lng:number;lat:number;label?:string}
export interface GeographicScatterConfig {data?:GeographicPoint[];options?:ScatterPatch;visible?:boolean;stopClusterZoom?:number;heatLinked?:boolean}
export interface ProjectedMarker {x:number;y:number;ids:string[]}
export function validateGeographicScatter(config:GeographicScatterConfig){
 if(!config||typeof config!=='object'||Array.isArray(config))throw Error('geographicScatter必须是对象');
 if(Object.keys(config).some(k=>!['data','options','visible','stopClusterZoom','heatLinked'].includes(k)))throw Error('未知地理散点字段');
 if(config.heatLinked!==undefined&&typeof config.heatLinked!=='boolean')throw Error('heatLinked必须为布尔值');
 normalizeLogicalScatterOptions(config.options);
 if(config.visible!==undefined&&typeof config.visible!=='boolean')throw Error('地理散点visible必须是布尔值');
 if(config.stopClusterZoom!==undefined&&(!Number.isFinite(config.stopClusterZoom)||config.stopClusterZoom<0||config.stopClusterZoom>24))throw Error('stopClusterZoom范围0–24');
 const ids=new Set<string>();const data=config.data??[];
 if(!Array.isArray(data)||data.length>50000)throw Error('地理散点数据须为数组，最多50000点');
 for(const p of data){if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id)||!Number.isFinite(p.lng)||Math.abs(p.lng)>180||!Number.isFinite(p.lat)||Math.abs(p.lat)>85.051129||(p.label!==undefined&&typeof p.label!=='string'))throw Error('地理散点需要唯一ID和有效经纬度');ids.add(p.id);}
}
/** CSS screen grid; deliberately distinct from LogicalScatter's logical-zoom grid. */
export function projectGeographicMarkers(data:readonly GeographicPoint[],project:(p:GeographicPoint)=>{x:number;y:number},zoom:number,distance:number,minimum:number,stopZoom:number):ProjectedMarker[]{
 const points=data.map(p=>({...project(p),ids:[p.id]})).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
 if(zoom>=stopZoom)return points;
 const bins=new Map<string,ProjectedMarker[]>();
 for(const p of points){const key=`${Math.floor(p.x/distance)}:${Math.floor(p.y/distance)}`;const bin=bins.get(key)??[];bin.push(p);bins.set(key,bin);}
 return [...bins.values()].flatMap(bin=>bin.length<minimum?bin:[{x:bin.reduce((n,p)=>n+p.x,0)/bin.length,y:bin.reduce((n,p)=>n+p.y,0)/bin.length,ids:bin.flatMap(p=>p.ids).sort()}]);
}
// R4 pin silhouette, CSS sizing and tone palette; no scene data or background ownership.
const PIN='M12 0C18.6274 0 24 5.37258 24 12C24 17.2034 20.6873 21.6305 16.0565 23.2938C15.8452 23.3697 15.6608 23.5078 15.5363 23.6946L12.832 27.7518C12.4362 28.3456 11.5637 28.3456 11.1679 27.7519L8.46267 23.6945C8.33819 23.5078 8.15383 23.3697 7.94265 23.2938C3.31227 21.6303 0 17.2031 0 12C0 5.37258 5.37258 0 12 0Z';
const tones={light:{red:'#E12128',green:'#09AA71',blue:'#2070F3',gray:'#939393'},dark:{red:'#E7434A',green:'#36C18D',blue:'#2070F3',gray:'#AEAEAE'}};
/** 经纬度散点。借用已加载的地图，自己管理透明画布；尺寸单位为CSS像素。
 * @example
 * const points = new GeographicScatter(map, {data: [{id: 'event', lng: 121.5, lat: 31.24}]});
 * points.setOptions({pointRadius: 4});
 * points.dispose();
 */
export class GeographicScatter {
 readonly canvas=document.createElement('canvas');
 private ctx:CanvasRenderingContext2D;private path=new Path2D(PIN);private state:GeographicScatterConfig={};
 private markers:ProjectedMarker[]=[];private selected:string|null=null;private frame=0;private disposed=false;
 private system=matchMedia('(prefers-color-scheme: dark)');private observer?:ResizeObserver;
 private map:LibreMap;
 constructor(map:LibreMap,config:GeographicScatterConfig){
  this.map=map;
  validateGeographicScatter(config);const ctx=this.canvas.getContext('2d');if(!ctx)throw Error('Canvas 2D不可用');this.ctx=ctx;
  this.canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  this.canvas.setAttribute('role','img');this.canvas.dataset.geographicScatter='true';
  try{this.map.getContainer().append(this.canvas);
  this.observer=new ResizeObserver(this.schedule);this.observer.observe(this.map.getContainer());
  this.map.on('move',this.schedule);this.map.on('resize',this.schedule);this.map.on('click',this.click);this.system.addEventListener('change',this.schedule);
  this.update(config);}catch(error){try{this.dispose();}catch{}throw error;}
 }
 update(config:GeographicScatterConfig){if(this.disposed)throw Error('地理散点已销毁');validateGeographicScatter(config);this.state=structuredClone({...config,options:normalizeLogicalScatterOptions(config.options)});if(!config.data?.some(p=>p.id===this.selected))this.selected=null;this.canvas.hidden=config.visible===false;this.schedule();}
 getConfig():GeographicScatterConfig{return structuredClone(this.state);}
 setVisible(visible:boolean){this.update({...this.state,visible});}
 setData(data:GeographicPoint[]){this.update({...this.state,data});}
 setOptions(options:ScatterPatch){if(!options||typeof options!=='object'||Array.isArray(options))throw Error('散点参数必须为对象');this.update({...this.state,options:normalizeLogicalScatterOptions({...this.state.options,...options})});}
 private schedule=()=>{if(this.disposed||this.frame)return;this.frame=requestAnimationFrame(()=>{this.frame=0;this.draw();});};
 private click=(e:MapMouseEvent)=>{const o=normalizeLogicalScatterOptions(this.state.options);const marker=[...this.markers].reverse().find(p=>Math.hypot(p.x-e.point.x,p.y-e.point.y)<(p.ids.length>1?o.clusterPinWidth/2+6:Math.max(10,o.pointRadius+6)));this.selected=marker?.ids[0]??null;this.schedule();};
 private draw(){
  const host=this.map.getContainer(),w=host.clientWidth,h=host.clientHeight,dpr=Math.min(devicePixelRatio||1,2),c=this.ctx;
  if(this.canvas.width!==Math.round(w*dpr)||this.canvas.height!==Math.round(h*dpr)){this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);}
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
  const o=normalizeLogicalScatterOptions(this.state.options),mode=o.colorMode==='system'?(this.system.matches?'dark':'light'):o.colorMode,p=o[mode==='dark'?'darkColors':'lightColors'];
  this.markers=this.state.visible===false?[]:projectGeographicMarkers(this.state.data??[],p=>this.map.project([p.lng,p.lat]),this.map.getZoom(),o.clusterDistance,o.minClusterCount,this.state.stopClusterZoom??17);
  for(const m of this.markers){if(m.x< -50||m.x>w+50||m.y< -50||m.y>h+50)continue;const selected=this.selected!==null&&m.ids.includes(this.selected),stroke=selected?o.selectedStrokeWidth:o.markerStrokeWidth;
   c.fillStyle=o.customMarkerColors[mode]??tones[mode][o.markerTone];c.strokeStyle=selected?p.selectedStrokeColor:p.markerStrokeColor;c.lineWidth=stroke;
   if(m.ids.length===1){c.beginPath();c.arc(m.x,m.y,o.pointRadius,0,Math.PI*2);c.fill();if(stroke)c.stroke();}
   else{const scale=o.clusterPinWidth/24;c.save();c.translate(m.x-o.clusterPinWidth/2,m.y-o.clusterPinWidth/2);c.scale(scale,scale);c.lineWidth=stroke/scale;c.fill(this.path);if(stroke)c.stroke(this.path);c.restore();
    const text=String(m.ids.length);c.font=`${o.countFontWeight} ${o.countFontSize*(text.length>=3?.82:1)}px ${o.countFontFamily||'sans-serif'}`;c.textAlign='center';c.textBaseline='middle';if(o.countStrokeWidth){c.strokeStyle=p.countStrokeColor;c.lineWidth=o.countStrokeWidth;c.strokeText(text,m.x,m.y+.5);}c.fillStyle=p.countColor;c.fillText(text,m.x,m.y+.5);}
  }
  const selected=(this.state.data??[]).find(p=>p.id===this.selected);this.canvas.setAttribute('aria-label',`地图散点，${this.state.data?.length??0}个点${selected?'，已选'+(selected.label??selected.id):''}`);
 }
 diagnostics(){return {pointCount:this.state.data?.length??0,markers:structuredClone(this.markers),selectedId:this.selected,visible:this.state.visible!==false,disposed:this.disposed};}
 dispose(){if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.frame);this.map.off('move',this.schedule);this.map.off('resize',this.schedule);this.map.off('click',this.click);this.system.removeEventListener('change',this.schedule);this.observer?.disconnect();this.canvas.remove();this.markers=[];}
}
