
import type {Map,GeoJSONSource} from 'maplibre-gl';
import {HeatField,lngLat,type HeatOptions,type HeatRecord} from '../heat-field/field';
let serial=0;
export class GridHeat {
 readonly id='authored-grid-'+(++serial);private visible=true;private dead=false;private dirty=true;private unsubscribe:()=>void;
 private map:Map;readonly field:HeatField;
 constructor(map:Map,field:HeatField){this.map=map;this.field=field;this.unsubscribe=field.subscribe(this.changed);try{map.on('style.load',this.changed);map.on('render',this.refresh);this.refresh();}catch(error){try{this.dispose();}catch{}throw error;}}
 private changed=()=>{this.dirty=true;this.refresh();};
 private refresh=()=>{if(this.dead||!this.dirty||(!this.map.getSource(this.id)&&!this.map.isStyleLoaded()))return;const s=this.field.getSnapshot();const data={type:'FeatureCollection' as const,features:s.cells.filter(c=>c.value/255>=this.field.getOptions().threshold&&c.style.size>0).map(c=>{const size=c.style.size,a=(1-size)/2,x=s.bounds[0]+c.x*s.step,y=s.bounds[1]+c.y*s.step;const coords=[[a,a],[1-a,a],[1-a,1-a],[a,1-a],[a,a]].map(([dx,dy])=>lngLat(x+dx*s.step,y+dy*s.step));return {type:'Feature' as const,properties:{color:c.style.color,alpha:c.style.alpha},geometry:{type:'Polygon' as const,coordinates:[coords]}};})};
 if(!this.map.getSource(this.id))this.map.addSource(this.id,{type:'geojson',data});else (this.map.getSource(this.id) as GeoJSONSource).setData(data);
 if(!this.map.getLayer(this.id)){const before=this.map.getStyle().layers.find(l=>l.type==='fill-extrusion'||l.type==='symbol')?.id;this.map.addLayer({id:this.id,type:'fill',source:this.id,paint:{'fill-color':['get','color'],'fill-opacity':['get','alpha'],'fill-antialias':true}},before);}this.map.setLayoutProperty(this.id,'visibility',this.visible?'visible':'none');this.dirty=false;};
 private active(){if(this.dead)throw Error('GridHeat已销毁');}
 setData(data:readonly HeatRecord[]){this.active();this.field.setData(data);}setOptions(p:Partial<HeatOptions>){this.active();this.field.setOptions(p);}setVisible(value:boolean){this.active();if(typeof value!=='boolean')throw Error('开关须为boolean');this.visible=value;this.changed();}getVisible(){return this.visible;}
 dispose(){if(this.dead)return;this.dead=true;this.unsubscribe();this.map.off('style.load',this.changed);this.map.off('render',this.refresh);if(this.map.getLayer(this.id))this.map.removeLayer(this.id);if(this.map.getSource(this.id))this.map.removeSource(this.id);}
}
