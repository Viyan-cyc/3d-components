import {styleMethods} from './baseline-style.js';
import {buildingsMethods} from './baseline-buildings.js';
import {shadowsMethods} from './baseline-shadows.js';
import {landmarksMethods} from './baseline-landmarks.js';


export class BaselineRenderer {
 constructor(map,preset,onFailure=()=>{},assets={}){
  this.map=map;this.mapRef={current:map.getContainer()};this.instanceId=crypto.randomUUID();this.disposed=false;this.onFailure=onFailure;this.timers=new Set();this.idles=new Set();this.listeners=[];
  this.assets={pearl:preset.project.landmarks.includes('oriental-pearl')?assets.pearl:null,halic:preset.project.landmarks.includes('halic-surroundings')?assets.halic:{type:'FeatureCollection',features:[]}};
  this.setPreset(preset);
 }
 later(fn,delay){const id=setTimeout(()=>{this.timers.delete(id);if(!this.disposed)fn();},delay);this.timers.add(id);return id;}
 idle(fn){if(!window.requestIdleCallback)return this.later(()=>fn({timeRemaining:()=>8}),0);const id=requestIdleCallback(deadline=>{this.idles.delete(id);if(!this.disposed)fn(deadline);},{timeout:120});this.idles.add(id);return id;}
 setPreset(p){this.state={...p.design.themes[p.design.theme],themeMode:p.design.theme,viewMode:p.view.mode,pitch:p.view.pitch3d,bearing:p.view.bearing,zoom:p.view.zoom};}
 setState(values,after){Object.assign(this.state,values);after?.();}
 save(){} // Parameter persistence belongs to the standalone host, not source localStorage.
 targetPitch(){return this.state.viewMode==='3d'?this.state.pitch:0;}
 on(event,fn){this.map.on(event,fn);this.listeners.push([event,fn]);}
 initialize(){
  this.applyChinese();this._worldLabelZoomRanges={};this.tuneLabels();this.addBuildings();this.addDistrictBoundaries();this.enforce3DLayerOrder();this._worldGroundZoomRanges={};this.applyAll();this.hideRoadArrows();
  this.on('zoom',()=>{
   const m=this.map,close=m.getZoom()>=15;if(close!==this._closeBuildings){this._closeBuildings=close;this.applyBuildingMaterial();this.applyShadow();}
   if(this.state.shadow&&close){m.setPaintProperty('sh-shadow-raster','raster-opacity',this.shadowRasterOpacity());this.scheduleTransitionShadows();}
  });
  this.on('moveend',()=>{if(this._pitchAdjusting)return;this.refreshRoundedBuildings();this.suppressHalicBaseGeometry();});
  this.on('resize',()=>{this._shadowCoordinateKey='';this.renderShadowRaster(this._shadowFeatures||[]);});
 }
 applyAll(){this.applyColors();this.applySky();this.applyLight();this.applyShadow();this.applyDistricts();this.applyLabelColors();this.applyLabelSize();this.applyRoadLabelDensity();}
 update(p){this.setPreset(p);this.applyAll();}
 get ready(){return !this.assetError&&(!this.assets.pearl||this._orientalPearlLayer?.ready);}
 dispose(){if(this.disposed)return;this.disposed=true;this._roundToken=(this._roundToken||0)+1;for(const id of this.timers)clearTimeout(id);for(const id of this.idles)cancelIdleCallback(id);this.timers.clear();this.idles.clear();for(const [e,fn] of this.listeners)this.map?.off(e,fn);this.listeners=[];this._roundedCache?.clear();this._shadowCanvas?.remove();for(const c of [this._shadowCanvas,this._shadowMaskCanvas,this._shadowBlurCanvas])if(c){c.width=1;c.height=1;}this.map=null;}
}
Object.assign(BaselineRenderer.prototype,styleMethods,buildingsMethods,shadowsMethods,landmarksMethods);
