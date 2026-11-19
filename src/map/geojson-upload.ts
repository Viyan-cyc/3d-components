import type {GeoJSONSource} from 'maplibre-gl';
/** Uploads owned GeoJSON without changing visible layers; map retains source ownership. */
export class GeoJSONUploads {
 private dead=false;
 private sources=new Map<GeoJSONSource,{current:string,pending:number,urls:Set<string>,revision:number,data?:GeoJSON.FeatureCollection}>();
 async set(source:GeoJSONSource,data:GeoJSON.FeatureCollection,cancelled:()=>boolean=()=>false):Promise<boolean>{
  if(this.dead||cancelled())return false;
  let state=this.sources.get(source);
  if(!state){state={current:'',pending:0,urls:new Set(),revision:0};this.sources.set(source,state);}
  const revision=++state.revision,stale=()=>this.dead||cancelled()||state!.revision!==revision;
  const previous=state.data;
  if(!state.pending&&data.features.every(f=>f.id!==undefined)&&new Set(data.features.map(f=>f.id)).size===data.features.length){
   const old=new Map((previous?.features??[]).map(f=>[f.id,f])),ids=new Set(data.features.map(f=>f.id));
   const add:GeoJSON.Feature[]=[],update:any[]=[];let start=performance.now();
   for(const feature of data.features){const before=old.get(feature.id);
    if(!before)add.push(feature);else{
     const props=feature.properties??{},oldProps=before.properties??{};
     const removeProperties=Object.keys(oldProps).filter(k=>!(k in props));
     const addOrUpdateProperties=Object.keys(props).filter(k=>JSON.stringify(props[k])!==JSON.stringify(oldProps[k])).map(key=>({key,value:props[key]}));
     if(before.geometry!==feature.geometry||removeProperties.length||addOrUpdateProperties.length)update.push({id:feature.id,...(before.geometry!==feature.geometry?{newGeometry:feature.geometry}:{}),removeProperties,addOrUpdateProperties});
    }
    if(performance.now()-start>=4){await new Promise<void>(r=>setTimeout(r,0));if(stale())return false;start=performance.now();}
   }
   const remove=(previous?.features??[]).filter(f=>!ids.has(f.id)).map(f=>f.id!);
   if(stale())return false;
   state.pending++;state.data=undefined;
   try{
    // The source starts with an empty FeatureCollection. Bounded public diffs
    // avoid serializing the entire first payload in a single main-thread task.
    // A cancelled partial upload is reset on the next call before it is shown.
    const batches=Math.max(1,Math.ceil(Math.max(add.length,remove.length,update.length)/32));
    for(let i=0;i<batches;i++){
     if(stale())return false;
     if(!previous||add.length||remove.length||update.length)await source.updateData({...(i===0&&!previous?{removeAll:true}:{}),add:add.slice(i*32,(i+1)*32),remove:remove.slice(i*32,(i+1)*32),update:update.slice(i*32,(i+1)*32)},true);
     if(i+1<batches)await new Promise<void>(r=>setTimeout(r,0));
    }
    if(state.revision===revision)state.data=data;return !stale();
   }
   finally{state.pending--;}
  }
  const chunks:BlobPart[]=['{"type":"FeatureCollection","features":['];let start=performance.now();
  for(let i=0;i<data.features.length;i++){
   chunks.push((i?',':'')+JSON.stringify(data.features[i]));
   if(performance.now()-start>=4){await new Promise<void>(r=>setTimeout(r,0));if(stale())return false;start=performance.now();}
  }
  chunks.push(']}');if(stale())return false;
  const url=URL.createObjectURL(new Blob(chunks,{type:'application/json'}));state.current=url;state.urls.add(url);state.pending++;state.data=undefined;
  try{await source.setData(url,true);if(state.revision===revision)state.data=data;return !stale();}
  finally{state.pending--;if(!state.pending){for(const old of state.urls)if(this.dead||old!==state.current){URL.revokeObjectURL(old);state.urls.delete(old);}}}
 }
 dispose(){if(this.dead)return;this.dead=true;for(const state of this.sources.values())for(const url of state.urls)URL.revokeObjectURL(url);this.sources.clear();}
}
