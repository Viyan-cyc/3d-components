import {OutsideComposite,outsideParameters,validateOutside,type OutsideOptions} from './outside';
export {outsideThemes,validateOutside} from './outside';
import maplibregl,{type StyleSpecification} from 'maplibre-gl';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as turf from '@turf/turf';
import {createSourceEngine,type Engine} from './source-engine.js';
import {normalize,themes,type MapParameters} from './parameters';
export {controls,themes,normalize} from './parameters';
export type {MapParameters} from './parameters';
export interface MapExperienceOptions {
 container:HTMLElement;style:string|StyleSpecification;center:[number,number];zoom?:number;pitch?:number;bearing?:number;mode?:'2d'|'3d';
 theme?:'light'|'dark';parameters?:Partial<MapParameters>;assets?:{ORIENTAL_PEARL_GLB_V3_BASE64?:string;HALIC_ORDINARY_BUILDINGS_V1?:unknown};
 onChange?:(state:unknown)=>void;
}
let serial=0;
/** Source-derived whole-map prototype; owns its map and rendering resources. */
export class MapExperience {
 private outside?:OutsideComposite;private readonly options:MapExperienceOptions;private readonly engine:Engine;private disposed=false;private parameters:MapParameters;
 private parametersPending=false;
 private flushParameters=()=>{if(!this.disposed&&this.parametersPending&&this.map.isStyleLoaded())this.setParameters({});};
 constructor(options:MapExperienceOptions){
  if(!options.container||options.container.childElementCount)throw Error('地图容器必须为空');
  if(!Array.isArray(options.center)||options.center.length!==2||!options.center.every(Number.isFinite)||Math.abs(options.center[0])>180||Math.abs(options.center[1])>85)throw Error('非法地图中心');
  for(const [v,min,max] of [[options.zoom??11,2.2,20],[options.pitch??45,15,75],[options.bearing??0,-360,360]])if(!Number.isFinite(v)||v<min||v>max)throw Error('非法视角');
  if(options.theme!==undefined&&!['light','dark'].includes(options.theme))throw Error('未知主题');
  if(options.mode!==undefined&&!['2d','3d'].includes(options.mode))throw Error('非法模式');
  this.options=options;this.parameters=normalize(options.parameters??{},themes[options.theme??'light']);
  this.engine=createSourceEngine({...options,assets:options.assets??{},canvasId:'map-experience-shadow-'+(++serial),parameters:{...this.parameters,zoom:options.zoom??11,pitch:options.pitch??45,bearing:options.bearing??0,viewMode:options.mode??((options.zoom??11)>=16.35?'3d':'2d'),themeMode:options.theme??'light'}},{maplibregl,turf,THREE,GLTFLoader});
  try{this.engine.componentDidMount();this.map.on('render',this.flushParameters);}catch(error){this.engine.dispose();throw error;}
 }
 get map(){return this.engine.map;}
 getView(){const m=this.map;return {center:m.getCenter().toArray() as [number,number],zoom:m.getZoom(),bearing:m.getBearing(),pitch:this.engine.state.viewMode==='2d'?0:m.getPitch(),targetPitch:this.engine.state.pitch,mode:this.engine.state.viewMode as '2d'|'3d'};}
 restoreView(v:{center:[number,number];zoom:number;bearing:number;pitch:number;targetPitch:number;mode:'2d'|'3d'}){
  if(this.disposed||!v||!Array.isArray(v.center)||v.center.length!==2||!v.center.every(Number.isFinite)||Math.abs(v.center[0])>180||Math.abs(v.center[1])>85||!['2d','3d'].includes(v.mode))throw Error('非法视角');
  for(const [n,min,max] of [[v.zoom,2.2,20],[v.bearing,-360,360],[v.pitch,0,75],[v.targetPitch,15,75]])if(!Number.isFinite(n)||n<min||n>max)throw Error('非法视角数值');
  if(v.mode==='2d'&&v.pitch!==0)throw Error('模式与俯仰不一致');
  this.engine.restoreCamera(v);this.setParameters({});
 }
 /** Ordinary buildings only; independent model transforms remain owned by their host. */
 /** Published after the visible building buffers have been switched. */
 onBuildingsCommitted(listener:(revision:number)=>void){return this.engine.onBuildingsCommitted(listener);}
 getBuildingState(){const zoom=this.map.getZoom();return {heightScale:this.engine.ordinaryBuildingHeightScale(),growth:this.engine.ordinaryBuildingGrowthScale(zoom),visible:zoom>=15};}
 getParameters(){return {...this.parameters};}
 setParameters(input:Partial<MapParameters>){
  if(this.disposed)throw Error('地图已释放');const next=normalize(input,this.parameters);this.parameters=next;Object.assign(this.engine.state,next);
  if(!this.map.isStyleLoaded()){this.parametersPending=true;return;}
  this.parametersPending=false;
  this.engine.applyColors();this.engine.applySky();this.engine.applyLight();this.engine.applyBuildingMaterial();this.engine.applyPearlStyle();this.engine.applyShadow();this.engine.applyDistricts();this.engine.applyLabelColors();this.engine.applyLabelSize();this.engine.applyRoadLabelDensity();this.outside?.invalidate();
 }
 setTheme(theme:'light'|'dark'){if(this.disposed)throw Error('地图已释放');if(theme!=='light'&&theme!=='dark')throw Error('未知主题');this.engine.state.themeMode=theme;this.setParameters(themes[theme]);this.outside?.setTheme(theme);}
 setMode(mode:'2d'|'3d'){if(this.disposed||!['2d','3d'].includes(mode))throw Error('非法模式或已释放');this.engine.switchViewMode(mode);}
 setPitch(value:number){if(this.disposed||!Number.isFinite(value)||value<15||value>75)throw Error('俯仰角范围15–75°');this.engine.updatePitchFromControl(value);}
 flyTo(center:[number,number],zoom=16,offset:[number,number]=[-145,120]){if(this.disposed||!Array.isArray(center)||center.length!==2||!center.every(Number.isFinite)||Math.abs(center[0])>180||Math.abs(center[1])>85||!Number.isFinite(zoom)||zoom<2.2||zoom>20||!Array.isArray(offset)||offset.length!==2||!offset.every(Number.isFinite))throw Error('非法定位');this.engine.flyTo(center[0],center[1],'',{zoom,offsetX:offset[0],offsetY:offset[1]});}
 setOutside(options:OutsideOptions|null){if(this.disposed)throw Error('地图已释放');if(!options){this.outside?.dispose();this.outside=undefined;return;}const next=validateOutside(options);if(this.outside){this.outside.update(next);return;}this.outside=new OutsideComposite(this,next,container=>new MapExperience({...this.options,container,center:this.map.getCenter().toArray() as [number,number],zoom:this.map.getZoom(),pitch:this.engine.state.pitch,bearing:this.map.getBearing(),theme:this.engine.state.themeMode as 'light'|'dark',mode:this.engine.state.viewMode as '2d'|'3d',parameters:{...this.parameters,...outsideParameters(next.style)},onChange:undefined}));}
 outsideDiagnostics(){return this.outside?.diagnostics()??null;}
 diagnostics(){return this.engine.pending();}
 resize(){if(!this.disposed)this.map.resize();}
 dispose(){if(this.disposed)return;this.disposed=true;this.map.off('render',this.flushParameters);this.outside?.dispose();this.outside=undefined;this.engine.dispose();}
}
