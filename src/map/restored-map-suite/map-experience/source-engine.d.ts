import type {Map,StyleSpecification} from 'maplibre-gl';
import type {MapParameters} from './parameters';
export interface Engine {
 map:Map;state:MapParameters & {themeMode:string;viewMode:string;zoom:number;bearing:number;pitch:number};
 componentDidMount():void;dispose():void;pending():{timers:number;frames:number;idles:number;disposed:boolean};
 applyColors():void;applySky():void;applyLight():void;applyBuildingMaterial():void;applyShadow():void;applyDistricts():void;applyLabelColors():void;applyLabelSize():void;applyRoadLabelDensity():void;applyPearlStyle():void;
 switchViewMode(mode:string):void;updatePitchFromControl(value:number):void;flyTo(lng:number,lat:number,name:string,options:Record<string,number>):void;
 onBuildingsCommitted(listener:(revision:number)=>void):()=>void;
 ordinaryBuildingHeightScale():number;
 ordinaryBuildingGrowthScale(zoom:number):number;
 restoreCamera(v:{center:[number,number];zoom:number;bearing:number;pitch:number;targetPitch:number;mode:'2d'|'3d'}):void;
}
export function createSourceEngine(config:{container:HTMLElement;center:[number,number];style:string|StyleSpecification;canvasId:string;parameters:MapParameters & {zoom:number;bearing:number;pitch:number;viewMode:string;themeMode:string};assets:Record<string,unknown>;onChange?: (state:unknown)=>void},libraries:Record<string,unknown>):Engine;
