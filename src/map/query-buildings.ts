import type {Map as MapLibreMap, MapGeoJSONFeature} from 'maplibre-gl';

/** Internal set query, not hit-test ordering. Query the ground-facing viewport in ID partitions. */
export async function queryBuildings(
 map:MapLibreMap,layers:string[],cancelled:()=>boolean=()=>false,
):Promise<MapGeoJSONFeature[]|null>{
 const canvas=map.getCanvas();
 const camera=()=>JSON.stringify([map.getCenter(),map.getZoom(),map.getBearing(),map.getPitch(),canvas.clientWidth,canvas.clientHeight]);
 const layerState=()=>JSON.stringify(layers.map(id=>{const layer=map.getLayer(id);return layer?[layer.source,'source-layer' in layer?layer['source-layer']:null,map.getFilter?.(id),map.getLayoutProperty?.(id,'visibility'),map.getPaintProperty?.(id,'fill-extrusion-height'),map.getPaintProperty?.(id,'fill-extrusion-base')]:null;}));
 const revision=camera(),styleRevision=layerState();let changed=false;
 // A rectangle crossing the horizon is not a valid ground query: its top
 // corners unproject behind the camera and can exclude the visible buildings.
 // Use the renderer's surface boundary, not a fixed pitch/FOV approximation.
 const point=map.project(map.getCenter());point.x=canvas.clientWidth/2;point.y=0;
 let top=0;
 if(!map.transform.isPointOnMapSurface(point)){
  let low=0,high=canvas.clientHeight;
  point.y=high;
  if(!map.transform.isPointOnMapSurface(point))return [];
  while(high-low>.5){point.y=(low+high)/2;if(map.transform.isPointOnMapSurface(point))high=point.y;else low=point.y;}
  top=Math.ceil(high);
 }
 const bounds:[[number,number],[number,number]]=[[0,top],[canvas.clientWidth,canvas.clientHeight]];
 const sources=new Set(layers.map(id=>map.getLayer(id)).filter(Boolean).map(l=>'source' in l! ? l.source:undefined));
 const onSource=(e:{sourceId?:string;sourceDataType?:string})=>{if(sources.has(e.sourceId)&&e.sourceDataType==='content')changed=true;};
 const stale=()=>changed||cancelled()||camera()!==revision||layerState()!==styleRevision;
 map.on('sourcedata',onSource);
 try{
  const found=new Map<string,MapGeoJSONFeature>();
  const partitions=16;
  for(let partition=0;partition<partitions;partition++){
   // Let the renderer and input callbacks run BEFORE every bounded query.
   await new Promise<void>(resolve=>setTimeout(resolve,0));
   if(stale())return null;
   const features=map.queryRenderedFeatures(bounds,{layers,filter:['==',['%', ['abs',['floor',['number',['id'],0]]],partitions],partition]});
   let start=performance.now();
   for(const feature of features){
    const key=JSON.stringify([feature.layer.id,feature.source,feature.sourceLayer,feature.id,feature.geometry,feature.properties]);
    if(!found.has(key))found.set(key,feature);
    if(performance.now()-start>=4){await new Promise<void>(resolve=>setTimeout(resolve,0));if(stale())return null;start=performance.now();}
   }
  }
  return stale()?null:[...found.values()];
 }finally{map.off('sourcedata',onSource);}
}
