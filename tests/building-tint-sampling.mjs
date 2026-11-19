import {samplingGLSL,tintSamplingGLSL} from '../src/map/restored-map-suite/heat-field/sampling.ts';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const chrome=process.argv[2];if(!chrome)throw Error('Pass Chrome executable path');
const dir=mkdtempSync(join(tmpdir(),'tint-gpu-'));
const shader=samplingGLSL+tintSamplingGLSL;
const body=`
const results=[];
function check(x,message){if(!x)throw Error(message);}
for(const version of [1,2]){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=1;
 const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true});check(gl,'WebGL unavailable');
 const compile=(kind,src)=>{const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);check(gl.getShaderParameter(s,gl.COMPILE_STATUS),gl.getShaderInfoLog(s));return s;};
 const prefix='#version 300 es\\n'+(version===1?'#define texture2D texture\\n':'');
 const vs=prefix+'in'+' vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
 const fs=prefix+'precision highp float;uniform sampler2D field;uniform float blur;'+'out vec4 color;'+${JSON.stringify(shader)}.replaceAll('texture2D(',version===2?'texture(':'texture2D(')+'void main(){'+'color'+'=heatTintSample(field,vec2(gl_FragCoord.x/256.,.5),vec2(2.,1.),blur);}';
 const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,vs));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);check(gl.getProgramParameter(p,gl.LINK_STATUS),gl.getProgramInfoLog(p));gl.useProgram(p);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
 function render(blur,hole=false){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,2,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,0,0,255,0,255,0,hole?0:255]));gl.uniform1f(gl.getUniformLocation(p,'blur'),blur);gl.drawArrays(gl.TRIANGLES,0,3);const out=new Uint8Array(1024);gl.readPixels(0,0,256,1,gl.RGBA,gl.UNSIGNED_BYTE,out);check(gl.getError()===gl.NO_ERROR,'GL error');return out;}
 const smooth=render(2.63),hard=render(0),hole=render(2.63,true);
 check(Math.abs(smooth[127*4]-smooth[128*4])<4,'smooth boundary jumps');
 check(smooth[127*4]>120&&smooth[127*4]<140,'not reference linear blend');
 check(hard[127*4]===255&&hard[128*4]===0,'zero blur lost hard cells');
 check(hole[180*4+3]===0&&hole[100*4]===255,'hole mask or normalized color incorrect');
 results.push((version===1?'Three GLSL compatibility':'MapLibre GLSL300')+' PASS continuous/reference-linear/zero/hole');
}
document.body.textContent=results.join('; ');
`;
try{
 const file=join(dir,'test.html');writeFileSync(file,`<body>RUNNING<script>try{${body}}catch(e){document.body.textContent='FAIL '+e.stack;}</script>`);
 const r=spawnSync(chrome,['--headless','--no-first-run','--no-default-browser-check','--enable-unsafe-swiftshader','--use-angle=swiftshader',`--user-data-dir=${join(dir,'profile')}`,'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:45000,maxBuffer:4e6});
 assert.equal(r.status,0,r.error?.message||r.stderr);const match=r.stdout.match(/<body>([^<]*)/);assert(match&&match[1].includes('MapLibre GLSL300 PASS'),r.stdout);console.log(match[1]);
}finally{try{rmSync(dir,{recursive:true,force:true});}catch{}}
