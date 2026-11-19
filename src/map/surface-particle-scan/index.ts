import * as THREE from 'three';
import {defaults,normalize,type ScanOptions} from './parameters';
import {sampleSurfaces,sampleSurfacesAsync,type SurfaceData} from './sampling';
import {vertexShader,fragmentShader} from './shaders';
export {defaults,controls} from './parameters';
export type {ScanOptions,SurfaceData};
/** Borrowed geometry in host-local metres (X east, Y up, Z south).
 * @example
 * const scan = new SurfaceParticleScan(() => map.triggerRepaint());
 * scene.add(scan);
 * scan.setData({ buildings: [], meshes: [] });
 * scan.setOptions({ enabled: true });
 * // Host supplies shared depth, full-height surfaces and tick(deltaSeconds).
 * scan.dispose();
 * Owns points only. Host owns map/scene/camera, depth buffer and animation scheduling. */
export class SurfaceParticleScan extends THREE.Group {
 private options=normalize();private data:SurfaceData={buildings:[],meshes:[]};
 private revision=0;private dead=false;private playing=true;private elapsed=0;
 private points:THREE.Points;private shader:THREE.ShaderMaterial;
 private stats={count:0,effectiveSpacing:10,maxHeight:0};
 private readonly invalidate:()=>void;
 constructor(invalidate:()=>void,options:ScanOptions={}){
  super();this.invalidate=invalidate;this.name='surface_particle_scan';this.options=normalize(options);
  this.shader=new THREE.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,toneMapped:false,vertexShader,fragmentShader,
   uniforms:{uViewport:{value:new THREE.Vector4(0,0,1,1)},uScanCenter:{value:new THREE.Vector2()},uTime:{value:0},uGrowth:{value:1},uMeshGrowth:{value:1},uMaxHeight:{value:468},uDpr:{value:1},uZoomFade:{value:1},uSize:{value:3.6},uRadius:{value:720},uPeriod:{value:8},uWidth:{value:32},uOpacity:{value:.92},uEmission:{value:1.2},uStops:{value:new THREE.Vector3(0,.5,1)},uColor1:{value:new THREE.Vector3()},uColor2:{value:new THREE.Vector3()},uColor3:{value:new THREE.Vector3()}}});
  this.points=new THREE.Points(new THREE.BufferGeometry(),this.shader);this.points.frustumCulled=false;this.points.renderOrder=100;this.add(this.points);this.applyOptions();
 }
 private assertLive(){if(this.dead)throw Error('扫光组件已销毁');}
 private applyOptions(){const o=this.options,u=this.shader.uniforms;this.visible=o.enabled;u.uScanCenter!.value.set(o.centerX,o.centerZ);
  for(const [name,key] of Object.entries({uSize:'size',uRadius:'radius',uPeriod:'period',uWidth:'width',uOpacity:'opacity',uEmission:'emission'}))u[name]!.value=o[key as keyof typeof o];
  for(let i=1;i<=3;i++){const h=o[('color'+i) as 'color1'];u['uColor'+i]!.value.set(parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255);}
 }
 private commit(data:SurfaceData,options:typeof defaults){
  this.install(data,options,sampleSurfaces(data,options));
 }
 private install(data:SurfaceData,options:typeof defaults,result:ReturnType<typeof sampleSurfaces>){
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(result.positions,3));geometry.setAttribute('aSurfaceNormal',new THREE.Float32BufferAttribute(result.normals,3));geometry.setAttribute('aKind',new THREE.Float32BufferAttribute(result.kinds,1));
  const previous=this.points.geometry;this.points.geometry=geometry;previous.dispose();this.data=data;this.options=options;this.stats={count:result.kinds.length,effectiveSpacing:result.spacing,maxHeight:result.maxHeight};this.shader.uniforms.uMaxHeight!.value=result.maxHeight;this.applyOptions();this.invalidate();
 }
 setData(data:SurfaceData){this.assertLive();this.revision++;this.commit(data,this.options);}
 /** Keeps the previous geometry visible until the complete replacement is ready. */
 async setDataAsync(data:SurfaceData,cancelled:()=>boolean=()=>false):Promise<boolean>{
  this.assertLive();const revision=++this.revision,options=this.options;
  const stale=()=>this.dead||revision!==this.revision||cancelled();
  const result=await sampleSurfacesAsync(data,options,stale);if(!result||stale())return false;
  this.install(data,options,result);return true;
 }
 setOptions(patch:ScanOptions){this.assertLive();if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('扫光参数必须为对象');const next=normalize({...this.options,...patch});this.revision++;if(['spacing','facadeDensity','maxPoints','radius','centerX','centerZ'].some(k=>next[k as keyof typeof next]!==this.options[k as keyof typeof next]))this.commit(this.data,next);else{this.options=next;this.applyOptions();this.invalidate();}}
 getOptions(){return {...this.options};}
 getState(){return {...this.stats,playing:this.playing,progress:Math.min(1,this.elapsed/this.options.period),enabled:this.options.enabled};}
 setFrame(growth:number,dpr:number,width:number,height:number,visible=true,meshGrowth=growth){this.assertLive();if(!Number.isFinite(growth)||growth<0||!Number.isFinite(meshGrowth)||meshGrowth<0)throw Error('生长比例必须为非负有限数');this.shader.uniforms.uGrowth!.value=growth;this.shader.uniforms.uMeshGrowth!.value=meshGrowth;this.shader.uniforms.uDpr!.value=dpr;this.shader.uniforms.uViewport!.value.set(0,0,width,height);this.visible=this.options.enabled&&visible;}
 tick(delta:number){if(this.dead||!this.playing||!this.visible)return false;if(!Number.isFinite(delta)||delta<0)throw Error('时间步长无效');this.elapsed+=delta;if(this.elapsed>=this.options.period){if(this.options.loop)this.elapsed%=this.options.period;else{this.elapsed=this.options.period;this.playing=false;}}this.shader.uniforms.uTime!.value=this.elapsed;return this.playing;}
 pause(){this.assertLive();this.playing=false;this.invalidate();}play(){this.assertLive();if(this.elapsed>=this.options.period)this.elapsed=0;this.playing=true;this.invalidate();}
 restart(){this.assertLive();this.elapsed=0;this.shader.uniforms.uTime!.value=0;this.playing=true;this.invalidate();}
 seek(progress:number){this.assertLive();if(!Number.isFinite(progress)||progress<0||progress>1)throw Error('进度范围0–1');this.elapsed=progress*this.options.period;this.shader.uniforms.uTime!.value=this.elapsed;this.invalidate();}
 dispose(){if(this.dead)return;this.dead=true;this.revision++;this.playing=false;this.removeFromParent();this.points.geometry.dispose();this.shader.dispose();this.clear();this.data={buildings:[],meshes:[]};this.invalidate();}
}
