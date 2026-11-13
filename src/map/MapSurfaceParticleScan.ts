import * as THREE from 'three';
import maplibregl, { type CustomLayerInterface, type CustomRenderMethodInput } from 'maplibre-gl';
import { MapRuntime } from './MapRuntime';
import { normalizeScanOptions, sampleScanSurfaces, validateScanBuildings, type ScanBuilding, type ScanOptions } from './surface-scan';
export interface MapSurfaceScanOptions extends Partial<ScanOptions> {
  id?: string; buildings?: ScanBuilding[]; buildingLayerIds?: string[];
  onStatus?: (stats: ScanStats) => void;
}
export interface ScanStats { count: number; requestedSpacing: number; effectiveSpacing: number; skipped: number; warnings: string[]; rebuildMs: number }
/** Optional map-only effect. Explicit complete footprints are preferred to clipped rendered tiles.
 * No private RAF: active animation requests the host MapRuntime scheduler.
 * @example
 * const scan = new MapSurfaceParticleScan(runtime, { enabled: true, center: [0, 0], buildings });
 * scan.setOptions({ paused: true });
 * console.log(scan.getStats());
 * scan.dispose();
 */
export class MapSurfaceParticleScan {
  private runtime: MapRuntime;
  private options: ScanOptions;
  private data: ScanBuilding[];
  private layerIds: string[];
  private callback?: (stats: ScanStats) => void;
  private id: string;
  private renderer?: THREE.WebGLRenderer;
  private camera = new THREE.Camera();
  private scene = new THREE.Scene();
  private material: THREE.ShaderMaterial;
  private points: THREE.Points;
  private timer?: ReturnType<typeof setTimeout>;
  private disposed=false;
  private dirty=true;
  private elapsed=0;
  private last?: number;
  private stats: ScanStats={count:0,requestedSpacing:10,effectiveSpacing:10,skipped:0,warnings:[],rebuildMs:0};
  constructor(runtime: MapRuntime, input: MapSurfaceScanOptions = {}) {
    this.runtime=runtime;this.options=normalizeScanOptions(input);this.data=structuredClone(input.buildings??[]);validateScanBuildings(this.data);
    this.layerIds=[...(input.buildingLayerIds??[])];this.callback=input.onStatus;this.id=input.id??'a3d-surface-scan';
    if(runtime.map.getLayer(this.id))throw new Error(`Scan layer already exists: ${this.id}`);
    this.material=new THREE.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,toneMapped:false,
      uniforms:{time:{value:0},center:{value:new THREE.Vector2()},radius:{value:1},period:{value:8},width:{value:32},size:{value:3.6},ratio:{value:1},opacity:{value:.92},emission:{value:1.2},growth:{value:1},height:{value:0},viewport:{value:new THREE.Vector4()},colors:{value:[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]},stops:{value:new THREE.Vector3()}},
      vertexShader:`attribute vec3 surfaceNormal;attribute float kind;
        uniform float time,radius,period,width,size,ratio,opacity,emission,growth,height;uniform vec2 center;
        varying float alpha,gradient;varying vec3 plane;varying vec2 slope;
        void main(){vec3 p=position;if(kind>.5)p.y*=growth;
          float wave=mod(time,period)/period*(radius+height*.55+width*6.)-width*3.;
          float d=length(p.xz-center)+max(0.,p.y)*.55-wave;
          alpha=exp(-pow(d/width,2.))*opacity*(1.-smoothstep(radius*.875,radius,length(p.xz-center)));
          gradient=smoothstep(-width*.8,width*.8,d);
          mat4 m=projectionMatrix*modelViewMatrix;vec3 n=normalize(surfaceNormal);
          vec3 t=normalize(cross(abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),n)),b=cross(n,t);
          vec4 clip=m*vec4(p,1.),ca=m*vec4(p+t,1.),cb=m*vec4(p+b,1.);
          plane=clip.xyz/clip.w;vec3 da=ca.xyz/ca.w-plane,db=cb.xyz/cb.w-plane;float det=da.x*db.y-da.y*db.x;
          slope=abs(det)>1.e-12?vec2(da.z*db.y-da.y*db.z,da.x*db.z-da.z*db.x)/det:vec2(0.);
          gl_Position=clip;gl_PointSize=size*ratio*(1.+1.6*(1.-exp(-emission)));}`,
      fragmentShader:`uniform vec3 colors[3],stops;uniform vec4 viewport;uniform float emission;
        varying float alpha,gradient;varying vec3 plane;varying vec2 slope;
        void main(){vec2 q=(gl_PointCoord-.5)*2.;float e=1.-exp(-emission),edge=max(abs(q.x),abs(q.y));
          float core=1.-smoothstep(.35,.76,edge*(1.+1.6*e));float a=alpha*(core+.3*e*exp(-3.*dot(q,q))*(1.-smoothstep(.72,1.,edge)));if(a<.008)discard;
          vec3 c=gradient<stops.y?mix(colors[0],colors[1],clamp((gradient-stops.x)/(stops.y-stops.x),0.,1.)):mix(colors[1],colors[2],clamp((gradient-stops.y)/(stops.z-stops.y),0.,1.));
          vec2 ndc=(gl_FragCoord.xy-viewport.xy)/viewport.zw*2.-1.;float depth=plane.z+dot(slope,ndc-plane.xy);
          gl_FragDepth=clamp(gl_DepthRange.near+(depth*.5+.5)*gl_DepthRange.diff-.0000005*abs(gl_DepthRange.diff),0.,1.);
          gl_FragColor=vec4(mix(c,min(vec3(1.),c*(1.+.55*e)),core),min(a,1.));}`});
    this.points=new THREE.Points(new THREE.BufferGeometry(),this.material);this.points.frustumCulled=false;this.scene.add(this.points);
    try{this.install();runtime.map.on('style.load',this.install);runtime.map.on('moveend',this.refresh);runtime.map.on('sourcedata',this.source);document.addEventListener('visibilitychange',this.visibility);this.schedule();}
    catch(error){this.dispose();throw error;}
  }
  private install=()=>{
    if(this.disposed||this.runtime.map.getLayer(this.id))return;
    const layer:CustomLayerInterface={id:this.id,type:'custom',renderingMode:'3d',
      onAdd:(_map,gl)=>{this.renderer=new THREE.WebGLRenderer({canvas:this.runtime.canvas,context:gl});this.renderer.autoClear=false;this.renderer.toneMapping=THREE.NoToneMapping;},
      render:(_gl,input)=>this.draw(input),onRemove:()=>{this.renderer?.dispose();this.renderer=undefined;this.last=undefined;}};
    this.runtime.map.addLayer(layer);this.refresh();
  };
  private source=(event:{isSourceLoaded?:boolean})=>{if(event.isSourceLoaded&&this.layerIds.length)this.refresh();};
  private visibility=()=>{this.last=undefined;if(!document.hidden)this.schedule();};
  private refresh=()=>{if(this.layerIds.length)this.dirty=true;this.schedule();};
  private schedule(){
    clearTimeout(this.timer);this.timer=undefined;
    if(this.disposed)return;
    if(this.options.enabled&&this.dirty)this.timer=setTimeout(()=>{this.timer=undefined;try{this.rebuild();}catch(error){this.stats.warnings=[String(error)];this.report();}this.runtime.requestFrame();},120);
    this.runtime.requestFrame();
  }
  private report(){this.callback?.(this.getStats());}
  private rebuild(){
    const start=performance.now(),data=[...this.data],warnings:string[]=[];let skipped=0;
    const map=this.runtime.map;
    if(this.layerIds.length){
      warnings.push('Rendered building tiles may be clipped; complete explicit footprints are preferred.');
      const layers=this.layerIds.filter(id=>map.getLayer(id));
      if(layers.length!==this.layerIds.length)warnings.push('Some building layers are unavailable.');
      const inverse=this.runtime.basis.clone().invert(),seen=new Set<string>();
      for(const f of layers.length?map.queryRenderedFeatures({layers}):[]){
        if(f.geometry.type!=='Polygon'&&f.geometry.type!=='MultiPolygon'){skipped++;continue;}
        const top=Number(f.properties?.render_height??f.properties?.height),bottom=Number(f.properties?.render_min_height??f.properties?.min_height??0);
        if(!Number.isFinite(top)||!Number.isFinite(bottom)||bottom<0||top<=bottom){skipped++;continue;}
        const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
        for(const polygon of polys){
          const key=JSON.stringify([f.source,f.sourceLayer,f.id,polygon,top,bottom]);if(seen.has(key))continue;seen.add(key);
          const rings=polygon.map(r=>r.map(ll=>{const m=maplibregl.MercatorCoordinate.fromLngLat([ll[0],ll[1]]);const p=new THREE.Vector3(m.x,m.y,0).applyMatrix4(inverse);return [p.x,p.z] as [number,number];}));
          data.push({id:`tile:${key}`,rings,top,bottom});
        }
      }
    }
    if(!data.length)warnings.push('No valid building footprints: ground scan only.');
    if(skipped)warnings.push(`${skipped} features skipped: missing/invalid heights or geometry.`);
    const samples=sampleScanSurfaces(data,this.options);
    if(samples.effectiveSpacing>samples.requestedSpacing+1e-6)warnings.push('Particle budget increased the effective spacing.');
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(samples.positions,3));geometry.setAttribute('surfaceNormal',new THREE.BufferAttribute(samples.normals,3));geometry.setAttribute('kind',new THREE.BufferAttribute(samples.kinds,1));
    this.points.geometry.dispose();this.points.geometry=geometry;this.material.uniforms.height.value=samples.maxHeight;
    this.stats={count:samples.count,requestedSpacing:samples.requestedSpacing,effectiveSpacing:samples.effectiveSpacing,skipped,warnings,rebuildMs:performance.now()-start};this.dirty=false;this.report();
  }
  private draw(input:CustomRenderMethodInput){
    if(this.disposed||!this.options.enabled||document.hidden||!this.renderer){this.last=undefined;return;}
    const o=this.options,now=performance.now();if(!o.paused&&this.last!==undefined)this.elapsed+=Math.min(.08,(now-this.last)/1000);this.last=now;
    const u=this.material.uniforms;u.time.value=this.elapsed;u.center.value.set(...o.center);
    for(const k of ['radius','period','width','size','opacity','emission'] as const)u[k].value=o[k];
    u.growth.value=o.heightScale;u.ratio.value=this.runtime.map.getPixelRatio();
    u.viewport.value.set(0,0,this.runtime.canvas.width,this.runtime.canvas.height);u.stops.value.set(...o.stops.map(v=>v/100));
    o.colors.forEach((c,i)=>{const n=parseInt(c.slice(1),16);u.colors.value[i].set((n>>16)/255,((n>>8)&255)/255,(n&255)/255);});
    this.camera.projectionMatrix.fromArray(input.defaultProjectionData.mainMatrix).multiply(this.runtime.basis);
    this.renderer.resetState();try{this.renderer.render(this.scene,this.camera);}finally{this.renderer.resetState();}
    if(!o.paused)this.runtime.requestFrame();
  }
  setOptions(patch:Partial<ScanOptions>):void{
    if(this.disposed)throw new Error('Scan disposed');const next=normalizeScanOptions({...this.options,...patch});
    if(['center','radius','spacing','facadeDensity','count'].some(k=>JSON.stringify(next[k as keyof ScanOptions])!==JSON.stringify(this.options[k as keyof ScanOptions])))this.dirty=true;
    this.options=next;this.last=undefined;this.schedule();
  }
  setData(data:ScanBuilding[]):void{if(this.disposed)throw new Error('Scan disposed');validateScanBuildings(data);this.data=structuredClone(data);this.dirty=true;this.schedule();}
  getStats():ScanStats{return structuredClone(this.stats);}
  dispose():void{if(this.disposed)return;this.disposed=true;clearTimeout(this.timer);const map=this.runtime.map;map.off('style.load',this.install);map.off('moveend',this.refresh);map.off('sourcedata',this.source);document.removeEventListener('visibilitychange',this.visibility);if(map.getLayer(this.id))map.removeLayer(this.id);this.renderer?.dispose();this.points.geometry.dispose();this.material.dispose();this.runtime.requestFrame();}
}
