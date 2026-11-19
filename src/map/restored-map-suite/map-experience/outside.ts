import type {MapExperience} from './index';
import type {MapParameters} from './parameters';
import type {Polygon,MultiPolygon} from 'geojson';
export interface OutsideStyle {groundColor:string;roadColor:string;roadOutlineColor:string;waterColor:string;greenColor:string;buildingColor:string;placeColor:string;roadMajorColor:string;roadMinorColor:string;labelHaloColor:string;roadOutlineWidth:number;greenOpacity:number;labelOpacity:number;borderColor:string;borderWidth:number;borderOpacity:number;}
export interface OutsideOptions {boundary:Polygon|MultiPolygon;style:OutsideStyle;borderEnabled:boolean;}
export const outsideThemes:Record<'light'|'dark',OutsideStyle>={"light": {"groundColor": "#F6F8FA", "roadColor": "#F2F4F7", "roadOutlineColor": "#F2F4F7", "waterColor": "#E6EFFC", "greenColor": "#DEF2D9", "buildingColor": "#FFFFFF", "placeColor": "#C9C9C9", "roadMajorColor": "#C9C9C9", "roadMinorColor": "#C9C9C9", "labelHaloColor": "#FFFFFF", "roadOutlineWidth": 0, "greenOpacity": 0.5, "labelOpacity": 0.75, "borderColor": "#9AC2F5", "borderWidth": 2, "borderOpacity": 1}, "dark": {"groundColor": "#191919", "roadColor": "#1C1C1C", "roadOutlineColor": "#292C30", "waterColor": "#27282B", "greenColor": "#2F322F", "buildingColor": "#25282D", "placeColor": "#393939", "roadMajorColor": "#393939", "roadMinorColor": "#393939", "labelHaloColor": "#191919", "roadOutlineWidth": 0, "greenOpacity": 0.5, "labelOpacity": 1, "borderColor": "#595959", "borderWidth": 2.5, "borderOpacity": 0.85}};
export function validateOutside(input:OutsideOptions):OutsideOptions {
 if(!input||typeof input.borderEnabled!=='boolean'||!input.boundary||!['Polygon','MultiPolygon'].includes(input.boundary.type))throw Error('需要Polygon/MultiPolygon边界与描边开关');
 const polygons=input.boundary.type==='Polygon'?[input.boundary.coordinates]:input.boundary.coordinates;
 if(!polygons.length)throw Error('边界为空');
 for(const poly of polygons){if(!Array.isArray(poly)||!poly.length)throw Error('边界无环');for(const ring of poly){if(!Array.isArray(ring)||ring.length<4)throw Error('环至少4点');for(const pt of ring)if(pt.length!==2||!pt.every(Number.isFinite)||Math.abs(pt[0])>180||Math.abs(pt[1])>85)throw Error('非法WGS84点');if(ring[0][0]!==ring.at(-1)![0]||ring[0][1]!==ring.at(-1)![1])throw Error('边界环未闭合');}}
 const s=input.style;if(!s||Object.keys(s).sort().join()!==Object.keys(outsideThemes.light).sort().join())throw Error('范围外样式字段不完整');
 for(const [key,value] of Object.entries(s)){if(key.endsWith('Color')){if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))throw Error('非法范围外颜色');}else {const max=key.endsWith('Opacity')?1:key==='borderWidth'?20:2;if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>max)throw Error('非法范围外数值');}}
 return structuredClone(input);
}
export function outsideParameters(s:OutsideStyle):Partial<MapParameters>{return {ground:s.groundColor,road:s.roadColor,roadOutline:s.roadOutlineColor,water:s.waterColor,green:s.greenColor,building:s.buildingColor,placeColor:s.placeColor,roadMajorColor:s.roadMajorColor,roadMinorColor:s.roadMinorColor,labelHalo:s.labelHaloColor,roadOutlineWidth:s.roadOutlineWidth,greenParkOpacity:s.greenOpacity,greenWoodOpacity:s.greenOpacity,greenGrassOpacity:s.greenOpacity,greenOtherOpacity:s.greenOpacity};}
type Frame={canvas:HTMLCanvasElement;path:Path2D;width:number;height:number;ratio:number};
/** Two bounded render snapshots, matched before one visible composite is committed. */
export class OutsideComposite {
 private readonly inside:MapExperience;private outside:MapExperience;private surface:HTMLCanvasElement;private host:HTMLDivElement;private options:OutsideOptions;private revision=0;private disposed=false;
 private queues:[Map<string,Frame>,Map<string,Frame>]=[new Map(),new Map()];private observer?:ResizeObserver;private oldOpacity:string;private commits=0;
 private committedKey:string|null=null;private syncPending=true;
 private camera=()=>{const m=this.inside.map;return {center:m.getCenter().toArray() as [number,number],zoom:m.getZoom(),bearing:m.getBearing(),pitch:m.getPitch(),roll:m.getRoll(),padding:m.getPadding()};};
 constructor(inside:MapExperience,options:OutsideOptions,create:(host:HTMLElement)=>MapExperience){
  this.inside=inside;this.options=validateOutside(options);const root=inside.map.getContainer();
  this.host=document.createElement('div');Object.assign(this.host.style,{position:'absolute',inset:'0',opacity:'0',pointerEvents:'none'});this.host.setAttribute("aria-hidden","true");root.append(this.host);
  this.surface=document.createElement('canvas');Object.assign(this.surface.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'1'});root.append(this.surface);
  this.oldOpacity=inside.map.getCanvas().style.opacity;
  try{this.outside=create(this.host);}catch(e){this.host.remove();this.surface.remove();throw e;}
  try {
  this.outside.map.on('style.load',this.ready);this.outside.map.on('render',this.captureOutside);inside.map.on('render',this.captureInside);inside.map.on('move',this.sync);
  this.observer=new ResizeObserver(()=>{this.outside.resize();this.invalidate();});this.observer.observe(root);this.sync();
  } catch(error) { this.dispose(); throw error; }
 }
 private ready=()=>{if(this.disposed)return;this.applyLabels();this.invalidate();};
 private sync=()=>{this.syncPending=true;if(this.disposed||!this.inside.map.isStyleLoaded()||!this.outside.map.isStyleLoaded())return;const a=this.inside.map,b=this.outside.map;b.jumpTo(this.camera());b.setCenterElevation(a.getCenterElevation());if(JSON.stringify(b.getProjection())!==JSON.stringify(a.getProjection()))b.setProjection(a.getProjection());this.syncPending=false;};
 private applyLabels=()=>{const m=this.outside.map;if(!m.isStyleLoaded())return;for(const l of m.getStyle().layers??[])if(l.type==='symbol')m.setPaintProperty(l.id,'text-opacity',this.options.style.labelOpacity);};
 update(options:OutsideOptions){const next=validateOutside(options);this.options=next;this.outside.setParameters(outsideParameters(next.style));this.applyLabels();this.invalidate();}
 setTheme(mode:'light'|'dark'){this.outside.setTheme(mode);this.outside.setParameters(outsideParameters(this.options.style));this.applyLabels();this.invalidate();}
 private captureInside=()=>{if(this.syncPending||JSON.stringify(this.outside.map.getProjection())!==JSON.stringify(this.inside.map.getProjection()))this.sync();this.capture(0,this.inside);};
 private captureOutside=()=>{if(this.syncPending){this.sync();this.inside.map.triggerRepaint();}this.capture(1,this.outside);};
 private key(view:MapExperience){const m=view.map,c=m.getCanvas();return JSON.stringify([this.revision,m.getCenter().toArray(),m.getZoom(),m.getBearing(),m.getPitch(),m.getRoll(),m.getCenterElevation(),m.getPadding(),m.getProjection(),c.width,c.height,c.clientWidth,c.clientHeight]);}
 private capture(side:0|1,view:MapExperience){
  if(this.disposed||!view.map.isStyleLoaded())return;const src=view.map.getCanvas();if(!src.width||!src.height||!src.clientWidth)return;
  const key=this.key(view),canvas=document.createElement('canvas');canvas.width=src.width;canvas.height=src.height;canvas.getContext('2d')!.drawImage(src,0,0);
  const path=new Path2D(),polys=this.options.boundary.type==='Polygon'?[this.options.boundary.coordinates]:this.options.boundary.coordinates;
  for(const poly of polys)for(const ring of poly){ring.forEach((xy,i)=>{const pt=view.map.project(xy as [number,number]);if(i===0)path.moveTo(pt.x,pt.y);else path.lineTo(pt.x,pt.y);});path.closePath();}
  const frame={canvas,path,width:src.width,height:src.height,ratio:src.width/src.clientWidth};const queue=this.queues[side];const old=queue.get(key);if(old){old.canvas.width=0;old.canvas.height=0;}queue.set(key,frame);
  while(queue.size>2){const first=queue.keys().next().value!;const f=queue.get(first)!;f.canvas.width=0;f.canvas.height=0;queue.delete(first);}
  const a=this.queues[0].get(key),b=this.queues[1].get(key);if(!a||!b)return;
  // Draw into a fresh complete frame; never clear the visible previous frame on mismatch.
  const complete=document.createElement('canvas');complete.width=a.width;complete.height=a.height;const ctx=complete.getContext('2d')!;ctx.drawImage(b.canvas,0,0);ctx.save();ctx.scale(a.ratio,a.ratio);ctx.clip(a.path,'evenodd');ctx.drawImage(a.canvas,0,0,a.width/a.ratio,a.height/a.ratio);ctx.restore();
  if(this.options.borderEnabled){ctx.save();ctx.scale(a.ratio,a.ratio);const outside=new Path2D();outside.rect(0,0,a.width/a.ratio,a.height/a.ratio);outside.addPath(a.path);ctx.clip(outside,'evenodd');ctx.strokeStyle=this.options.style.borderColor;ctx.globalAlpha=this.options.style.borderOpacity;ctx.lineWidth=this.options.style.borderWidth*2;ctx.stroke(a.path);ctx.restore();}
  if(this.surface.width!==a.width)this.surface.width=a.width;if(this.surface.height!==a.height)this.surface.height=a.height;
  this.surface.getContext('2d')!.drawImage(complete,0,0);this.inside.map.getCanvas().style.opacity='0';complete.width=0;complete.height=0;this.committedKey=key;this.commits++;
 }
 invalidate(){if(this.disposed)return;this.revision++;for(const q of this.queues){for(const f of q.values()){f.canvas.width=0;f.canvas.height=0;}q.clear();}this.sync();this.inside.map.triggerRepaint();this.outside.map.triggerRepaint();}
 diagnostics(){return {commits:this.commits,queues:this.queues.map(q=>q.size),revision:this.revision,committedKey:this.committedKey,currentKey:this.key(this.inside)};}
 dispose(){if(this.disposed)return;this.disposed=true;this.observer?.disconnect();this.inside.map.off('render',this.captureInside);this.inside.map.off('move',this.sync);this.outside.map.off('render',this.captureOutside);this.outside.map.off('style.load',this.ready);this.outside.dispose();this.inside.map.getCanvas().style.opacity=this.oldOpacity;for(const q of this.queues){for(const f of q.values()){f.canvas.width=0;f.canvas.height=0;}q.clear();}this.surface.width=0;this.surface.height=0;this.surface.remove();this.host.remove();}
}
