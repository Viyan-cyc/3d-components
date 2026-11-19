import * as THREE from 'three';
import {defaults} from './parameters';
export type Point2=[number,number];
export interface ScanBuilding {rings:Point2[][];height:number}
export interface ScanMesh {geometry:THREE.BufferGeometry;matrix:THREE.Matrix4}
export interface SurfaceData {buildings:ScanBuilding[];meshes:ScanMesh[]}
const insideRing=(x:number,z:number,r:Point2[])=>{let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i]!,b=r[j]!;if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;};
function* sampleSteps(data:SurfaceData,o:typeof defaults){
 if(!data||!Array.isArray(data.buildings)||!Array.isArray(data.meshes))throw Error('无效表面数据');
 for(const b of data.buildings){yield;if(!Number.isFinite(b.height)||b.height<0||!Array.isArray(b.rings)||b.rings.some(r=>r.length<3||r.some(p=>p.length!==2||!p.every(Number.isFinite))))throw Error('建筑轮廓或高度无效');}
 for(const mesh of data.meshes)if(!mesh.geometry?.isBufferGeometry||!mesh.matrix?.elements.every(Number.isFinite))throw Error('模型几何或变换无效');
 let spacing=o.spacing;let work=0;
 for(let attempt=0;attempt<24;attempt++,spacing*=1.25){
  const positions:number[]=[],normals:number[]=[],kinds:number[]=[],seen=new Set<string>();let maxHeight=0;const budget=Symbol('budget');
  const push=(x:number,y:number,z:number,kind:number,nx=0,ny=1,nz=0)=>{if(![x,y,z].every(Number.isFinite)||Math.hypot(x-o.centerX,z-o.centerZ)>o.radius)return;const key=kind+':'+[x,y,z].map(v=>Math.round(v*1000)).join(':');if(seen.has(key))return;seen.add(key);if(kinds.length>=o.maxPoints)throw budget;positions.push(x,y,z);normals.push(nx,ny,nz);kinds.push(kind);maxHeight=Math.max(y,maxHeight);};
  try{
   const n=Math.floor(o.radius/spacing);for(let x=-n;x<=n;x++)for(let z=-n;z<=n;z++){push(o.centerX+x*spacing,.65,o.centerZ+z*spacing,0);if(++work%256===0)yield;}
   const wall=spacing/o.facadeDensity;
   for(const b of data.buildings){yield;const outer=b.rings[0];if(!outer?.length)continue;
    const xmin=Math.max(o.centerX-o.radius,Math.min(...outer.map(p=>p[0]))),xmax=Math.min(o.centerX+o.radius,Math.max(...outer.map(p=>p[0]))),zmin=Math.max(o.centerZ-o.radius,Math.min(...outer.map(p=>p[1]))),zmax=Math.min(o.centerZ+o.radius,Math.max(...outer.map(p=>p[1])));if(xmin>xmax||zmin>zmax)continue;
    for(const ring of b.rings)for(let i=1;i<ring.length;i++){const a=ring[i-1]!,c=ring[i]!,dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);if(len<1e-7)continue;const axis=Math.abs(dx)>=Math.abs(dz)?0:1,delta=c[axis]-a[axis];
     for(let k=Math.ceil(Math.min(a[axis],c[axis])/wall-.5);(k+.5)*wall<=Math.max(a[axis],c[axis])+1e-7;k++){const t=((k+.5)*wall-a[axis])/delta,x=a[0]+dx*t,z=a[1]+dz*t;for(let y=wall*.5;y<b.height;y+=wall){push(x,y,z,1,dz/len,0,-dx/len);if(++work%256===0)yield;}}
    }
    for(let x=Math.ceil(xmin/spacing)*spacing;x<=xmax;x+=spacing)for(let z=Math.ceil(zmin/spacing)*spacing;z<=zmax;z+=spacing){if(++work%256===0)yield;if(insideRing(x,z,outer)&&!b.rings.slice(1).some(r=>insideRing(x,z,r)))push(x,b.height+.25,z,1);}
   }
   const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),normal=new THREE.Vector3(),temp=new THREE.Vector3();
   for(const mesh of data.meshes){const attr=mesh.geometry.getAttribute('position'),idx=mesh.geometry.index;if(!attr)continue;const count=idx?idx.count:attr.count;
    for(let i=0;i+2<count;i+=3){if(++work%256===0)yield;a.fromBufferAttribute(attr,idx?idx.getX(i):i).applyMatrix4(mesh.matrix);b.fromBufferAttribute(attr,idx?idx.getX(i+1):i+1).applyMatrix4(mesh.matrix);c.fromBufferAttribute(attr,idx?idx.getX(i+2):i+2).applyMatrix4(mesh.matrix);normal.subVectors(b,a).cross(temp.subVectors(c,a));if(normal.lengthSq()<1e-12)continue;normal.normalize();
     const abs=[Math.abs(normal.x),Math.abs(normal.y),Math.abs(normal.z)],axis=abs.indexOf(Math.max(...abs)),uv=axis===0?[1,2]:axis===1?[0,2]:[0,1],u=uv[0]!,v=uv[1]!,A=a.toArray(),B=b.toArray(),C=c.toArray(),den=(B[v]!-C[v]!)*(A[u]!-C[u]!)+(C[u]!-B[u]!)*(A[v]!-C[v]!);if(Math.abs(den)<1e-10)continue;
     for(let x=Math.ceil(Math.min(A[u]!,B[u]!,C[u]!)/wall)*wall;x<=Math.max(A[u]!,B[u]!,C[u]!)+1e-6;x+=wall)for(let y=Math.ceil(Math.min(A[v]!,B[v]!,C[v]!)/wall)*wall;y<=Math.max(A[v]!,B[v]!,C[v]!)+1e-6;y+=wall){if(++work%256===0)yield;const wa=((B[v]!-C[v]!)*(x-C[u]!)+(C[u]!-B[u]!)*(y-C[v]!))/den,wb=((C[v]!-A[v]!)*(x-C[u]!)+(A[u]!-C[u]!)*(y-C[v]!))/den,wc=1-wa-wb;if(Math.min(wa,wb,wc)<-.00001)continue;const p=[0,0,0];p[u]=x;p[v]=y;p[axis]=wa*A[axis]!+wb*B[axis]!+wc*C[axis]!;push(p[0]!,p[1]!,p[2]!,2,normal.x,normal.y,normal.z);}
    }
   }
   return {positions,normals,kinds,spacing,maxHeight};
  }catch(error){if(error!==budget)throw error;}
 }
 throw Error('无法在粒子预算内生成规整点阵');
}

export function sampleSurfaces(data:SurfaceData,o:typeof defaults){
 const steps=sampleSteps(data,o);let next=steps.next();while(!next.done)next=steps.next();return next.value;
}
/** Identical traversal and budget decisions; only scheduling differs. null means cancelled. */
export async function sampleSurfacesAsync(data:SurfaceData,o:typeof defaults,cancelled:()=>boolean=()=>false){
 const steps=sampleSteps(data,o);let start=performance.now();
 for(;;){if(cancelled())return null;const next=steps.next();if(next.done)return next.value;
  if(performance.now()-start>=4){await new Promise<void>(resolve=>setTimeout(resolve,0));start=performance.now();}
 }
}
