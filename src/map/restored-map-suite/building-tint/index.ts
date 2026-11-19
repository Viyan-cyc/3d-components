import {themes,normalize as normalizeMapStyle,type MapParameters} from '../map-experience/parameters';
import {samplingGLSL,tintSamplingGLSL,brightnessGLSL} from '../heat-field/sampling';
import {DataTexture,RGBAFormat,UnsignedByteType,NearestFilter,Matrix4,Vector2,Vector3,Vector4,NoColorSpace,Mesh,MeshStandardMaterial,type Material,type Object3D,type WebGLRenderer} from 'three';
import type {Map as LibreMap} from 'maplibre-gl';
import {HeatField,type HeatOptions,type HeatRecord,type FieldSnapshot} from '../heat-field/field';
type Context={gl:WebGL2RenderingContext;activeTexture:{set(value:number):void}};
type Coord={canonical:{x:number;y:number;z:number};wrap:number};
type Hook=(id:string,coord:Coord,context:Context)=>Record<string,unknown>;
type AdaptedMap=LibreMap&{__heatAdapterVersion?:string;__heatTint?:Hook};
type ModelEvent={scene:Object3D;sceneToMercator:Matrix4;renderer:WebGLRenderer};
export interface TintOptions {enabled:boolean;strength:number;brightness:number}
/** Owns only texture/program hooks; borrows map, models and all original materials. */
export class BuildingTint {
 private map:AdaptedMap;private field:HeatField;private options:TintOptions;private dead=false;private unsubscribe:()=>void=()=>{};
 private texture?:WebGLTexture;private gl?:WebGL2RenderingContext;private nativeVersion=-1;private dataTexture:DataTexture;
 private snapshot!:FieldSnapshot;private matrix=new Matrix4();private uniforms:{u_heatBlur:{value:number};u_brightness:{value:number};u_field:{value:DataTexture};u_fieldSize:{value:Vector2};u_fieldMatrix:{value:Matrix4};u_tintEnabled:{value:number};u_tintStrength:{value:number}};
 private designLight={u_tintLight:{value:new Vector3()},u_tintShade:{value:new Vector4()},u_tintLightColor:{value:new Vector3(1,1,1)}};
 private materials=new Map<Material,{compile:Material['onBeforeCompile'];key:Material['customProgramCacheKey']}>();
 private counters={nativeDraws:0,modelRenders:0,compiledMaterials:0,fieldVersion:0};
 constructor(map:LibreMap,field:HeatField,options:Partial<TintOptions>={}){
  this.map=map as AdaptedMap;this.field=field;this.options=this.validateOptions(options,{enabled:true,strength:1,brightness:1.5});
  if(this.map.__heatAdapterVersion!=='grid-heat-maplibre-5.24.0-v1')throw Error('宿主缺少已验证的MapLibre 5.24.0逐片段适配');
  if(this.map.__heatTint)throw Error('地图已存在建筑染色实例');
  this.dataTexture=new DataTexture(new Uint8Array(4),1,1,RGBAFormat,UnsignedByteType);this.dataTexture.minFilter=this.dataTexture.magFilter=NearestFilter;this.dataTexture.generateMipmaps=false;this.dataTexture.flipY=false;this.dataTexture.colorSpace=NoColorSpace;
  this.uniforms={u_heatBlur:{value:field.getOptions().colorBlur},u_brightness:{value:this.options.brightness},u_field:{value:this.dataTexture},u_fieldSize:{value:new Vector2(1,1)},u_fieldMatrix:{value:this.matrix},u_tintEnabled:{value:1},u_tintStrength:{value:1}};
  try{this.setLighting(themes.light);
  this.unsubscribe=field.subscribe(this.update);this.update();this.map.__heatTint=this.native;
  this.map.on('heatmodelrender',this.model as never);this.map.on('heatmodelremove',this.restore);this.map.on('remove',this.dispose);this.map.getCanvas().addEventListener('webglcontextrestored',this.contextRestored);}catch(error){try{this.dispose();}catch{}throw error;}
 }
 validateOptions(p:Partial<TintOptions>,base:TintOptions=this.options){if(!p||typeof p!=='object'||Array.isArray(p))throw Error('染色参数须为对象');for(const k of Object.keys(p))if(k!=='enabled'&&k!=='strength'&&k!=='brightness')throw Error('未知染色参数 '+k);const o={...base,...p};if(typeof o.enabled!=='boolean'||!Number.isFinite(o.strength)||o.strength<0||o.strength>1||!Number.isFinite(o.brightness)||o.brightness<0||o.brightness>2)throw Error('染色开关/强度非法');return o;}
 private active(){if(this.dead)throw Error('BuildingTint已销毁');}
 private contextRestored=()=>{this.texture=undefined;this.nativeVersion=-1;this.map.triggerRepaint();};
 private updateTexture(current:DataTexture,data:Uint8Array,width:number,height:number){
  if(current.image.width!==width||current.image.height!==height){
   const next=new DataTexture(data,width,height,RGBAFormat,current.type);next.minFilter=current.minFilter;next.magFilter=current.magFilter;next.generateMipmaps=current.generateMipmaps;next.flipY=current.flipY;next.colorSpace=current.colorSpace;next.needsUpdate=true;
   current.dispose();return next;
  }
  current.image={data,width,height};current.needsUpdate=true;return current;
 }
 private update=()=>{const s=this.field.getSnapshot();this.snapshot=s;
  this.dataTexture=this.updateTexture(this.dataTexture,s.pixels,s.width,s.height);
  // Existing compiled shaders retain these uniform objects, so update their values in place.
  this.uniforms.u_field.value=this.dataTexture;this.uniforms.u_heatBlur.value=this.field.getOptions().colorBlur;
  this.uniforms.u_fieldSize.value.set(s.width,s.height);this.counters.fieldVersion=s.version;this.map.triggerRepaint();
 };
 private native:Hook=(_id,coord,context)=>{
  if(this.dead||!this.options.enabled)return {};
  const gl=context.gl,s=this.snapshot;this.gl=gl;
  context.activeTexture.set(gl.TEXTURE7);
  if(!this.texture){this.texture=gl.createTexture()??undefined;if(!this.texture)throw Error('无法创建热力纹理');this.nativeVersion=-1;}
  gl.bindTexture(gl.TEXTURE_2D,this.texture);
  if(this.nativeVersion!==s.version){gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,s.width,s.height,0,gl.RGBA,gl.UNSIGNED_BYTE,s.pixels);this.nativeVersion=s.version;
  }
  context.activeTexture.set(gl.TEXTURE0);const n=2**coord.canonical.z,[x,y,w,h]=s.bounds;
  this.counters.nativeDraws++;
  return {u_heatBlur:this.uniforms.u_heatBlur.value,u_tintLight:this.designLight.u_tintLight.value.toArray(),u_tintLightColor:this.designLight.u_tintLightColor.value.toArray(),u_tintShade:this.designLight.u_tintShade.value.toArray(),u_brightness:this.options.brightness,u_heatSize:[s.width,s.height],u_heatEnabled:1,u_heatStrength:this.options.strength,u_heatSampler:7,u_heatTile:[((coord.canonical.x/n)+coord.wrap-x)/w,(coord.canonical.y/n-y)/h,1/n/8192/w,1/n/8192/h]};
 };
 private model=(event:ModelEvent)=>{
  if(this.dead||!this.options.enabled)return;
  const [x,y,w,h]=this.snapshot.bounds;
  this.matrix.set(1/w,0,0,-x/w,0,1/h,0,-y/h,0,0,1,0,0,0,0,1).multiply(event.sceneToMercator);
  this.uniforms.u_tintEnabled.value=1;this.uniforms.u_tintStrength.value=this.options.strength;this.uniforms.u_brightness.value=this.options.brightness;
  event.scene.traverse(object=>{if(!(object instanceof Mesh))return;
   if((object as Mesh&{isSkinnedMesh?:boolean;isInstancedMesh?:boolean}).isSkinnedMesh||(object as Mesh&{isInstancedMesh?:boolean}).isInstancedMesh)throw Error('当前染色适配不支持蒙皮/实例化模型');
   for(const material of Array.isArray(object.material)?object.material:[object.material]){
    if(this.materials.has(material))continue;
    if(!(material instanceof MeshStandardMaterial)||material.transparent)throw Error('模型需为不透明MeshStandardMaterial/PBR材质');
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey;this.materials.set(material,{compile,key});
    material.onBeforeCompile=(shader,renderer)=>{compile.call(material,shader,renderer);Object.assign(shader.uniforms,this.uniforms,this.designLight);
     shader.vertexShader='uniform mat4 u_fieldMatrix;varying vec2 v_fieldUV;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nv_fieldUV=(u_fieldMatrix*modelMatrix*vec4(transformed,1.0)).xy;');
     // Apply the reference display-space heat shading after PBR tone mapping.
     // Uncovered fragments retain the original PBR output and material unchanged.
     shader.fragmentShader='uniform float u_heatBlur;uniform float u_brightness;uniform sampler2D u_field;uniform vec2 u_fieldSize;uniform float u_tintEnabled;uniform float u_tintStrength;uniform vec3 u_tintLight;uniform vec3 u_tintLightColor;uniform vec4 u_tintShade;varying vec2 v_fieldUV;\n'+samplingGLSL+tintSamplingGLSL+brightnessGLSL+shader.fragmentShader.replace('#include <dithering_fragment>',`#include <dithering_fragment>
       vec2 tintUV=heatSampleUV(v_fieldUV,u_fieldSize);
       if(u_tintEnabled>0.5 && all(greaterThanEqual(tintUV,vec2(0.0))) && all(lessThan(tintUV,vec2(1.0)))){
        vec4 fieldColor=heatTintSample(u_field,v_fieldUV,u_fieldSize,u_heatBlur);
        if(fieldColor.a>0.5){
         vec3 worldNormal=normalize(inverseTransformDirection(normal,viewMatrix));
         float roof=step(0.5,worldNormal.y),lit=max(0.0,dot(worldNormal,u_tintLight));
         float shade=1.0-u_tintShade.x*(1.0-lit)*(1.0-roof*0.75);
         shade*=mix(1.0,u_tintShade.y,roof);
         float neutral=dot(mix(vec3(1.0),u_tintLightColor,lit*0.3),vec3(0.2126,0.7152,0.0722));
         gl_FragColor.rgb=mix(gl_FragColor.rgb,heatBrightness(fieldColor.rgb,u_brightness)*neutral*shade,u_tintStrength);
        }
       }`);this.counters.compiledMaterials++;
    };material.customProgramCacheKey=()=>key.call(material)+'|grid-building-tint-designer-v2';material.needsUpdate=true;
   }
  });this.counters.modelRenders++;
 };
 private restore=()=>{for(const [m,old] of this.materials){m.onBeforeCompile=old.compile;m.customProgramCacheKey=old.key;m.needsUpdate=true;}this.materials.clear();};
 /** Map design lighting in display space, matching v1.4 reference; no scene exposure tint. */
 setLighting(input:Partial<MapParameters>={}){
  const b=normalizeMapStyle(input,themes.light),shade=Math.pow(b.buildingShadeStrength,.72),gradient=b.buildingGradient;
  const contrast=Math.min(.88,gradient*(1-b.buildingBottomLight)*.012+shade*Math.min(.88,(.38+Math.pow(b.intensity,.82)*.36+gradient*(.1+b.buildingShadeStrength*.06))*(1-b.buildingBottomLight*(.05+gradient*.04))*(1-b.buildingGlow*.12))*(1-b.buildingFillLight*(.08+b.buildingShadeStrength*.08)));
  const az=b.azimuth*Math.PI/180,alt=b.altitude*Math.PI/180;
  this.designLight.u_tintLight.value.set(Math.sin(az)*Math.cos(alt),Math.sin(alt),-Math.cos(az)*Math.cos(alt));
  this.designLight.u_tintShade.value.set(contrast,1-(1-b.buildingTopLight)*shade*.42,gradient,b.buildingBottomLight);
  const hex=b.lightColor;this.designLight.u_tintLightColor.value.set(parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255);
 }
 setData(records:readonly HeatRecord[]){this.active();this.field.setData(records);}
 setFieldOptions(p:Partial<HeatOptions>){this.active();this.field.setOptions(p);}
 setOptions(p:Partial<TintOptions>){this.active();this.options=this.validateOptions(p,this.options);if(!this.options.enabled)this.restore();this.uniforms.u_tintEnabled.value=+this.options.enabled;this.uniforms.u_tintStrength.value=this.options.strength;this.map.triggerRepaint();}
 getOptions(){return {...this.options};}diagnostics(){return {...this.counters,materials:this.materials.size,enabled:this.options.enabled,disposed:this.dead};}
 dispose=()=>{if(this.dead)return;this.dead=true;this.unsubscribe();this.map.off('heatmodelrender',this.model as never);this.map.off('heatmodelremove',this.restore);this.map.off('remove',this.dispose);this.map.getCanvas().removeEventListener('webglcontextrestored',this.contextRestored);if(this.map.__heatTint===this.native)delete this.map.__heatTint;this.restore();if(this.texture)this.gl?.deleteTexture(this.texture);this.texture=undefined;this.dataTexture.dispose();};
}
