export interface ScanBuilding { id: string; rings: [number, number][][]; bottom: number; top: number }
export interface ScanOptions {
  enabled: boolean; paused: boolean; center: [number, number]; radius: number; spacing: number;
  facadeDensity: number; count: number; size: number; period: number; width: number;
  opacity: number; emission: number; colors: [string, string, string]; stops: [number, number, number]; heightScale: number;
}
export const SCAN_DEFAULTS: ScanOptions = { enabled: false, paused: false, center: [0,0], radius: 720, spacing: 10,
  facadeDensity: 1, count: 12000, size: 3.6, period: 8, width: 32, opacity: .92, emission: 1.2,
  colors: ['#1FC7F5','#B2ECF5','#FFBA47'], stops: [0,50,100], heightScale: 1 };
export function normalizeScanOptions(input: Partial<ScanOptions> = {}): ScanOptions {
  const o = structuredClone(SCAN_DEFAULTS);
  for (const key of Object.keys(SCAN_DEFAULTS) as (keyof ScanOptions)[]) if (input[key] !== undefined) (o as unknown as Record<string, unknown>)[key] = structuredClone(input[key]);
  const ranges = { radius:[1,10000], spacing:[1,100], facadeDensity:[.5,2], count:[1000,80000], size:[1,12], period:[.1,120], width:[1,1000], opacity:[0,1], emission:[0,3], heightScale:[0,1] };
  for (const [k,[lo,hi]] of Object.entries(ranges)) { const v=o[k as keyof ScanOptions]; if(typeof v!=='number'||!Number.isFinite(v)||v<lo||v>hi)throw new Error(`Invalid scan ${k}: ${lo}–${hi}`); }
  if (!Number.isInteger(o.count) || typeof o.enabled!=='boolean' || typeof o.paused!=='boolean') throw new Error('Invalid scan count/enabled/paused');
  if(!Array.isArray(o.center)||o.center.length!==2||!o.center.every(Number.isFinite))throw new Error('Invalid scan center');
  if(!Array.isArray(o.colors)||o.colors.length!==3||!o.colors.every(c=>/^#[0-9a-f]{6}$/i.test(c)))throw new Error('Invalid scan colors');
  if(!Array.isArray(o.stops)||o.stops.length!==3||!o.stops.every(Number.isFinite)||o.stops[0]<0||o.stops[2]>100||o.stops[1]-o.stops[0]<1||o.stops[2]-o.stops[1]<1)throw new Error('Scan stops must increase by at least 1%');
  return o;
}
export function validateScanBuildings(data: readonly ScanBuilding[]): void {
  const ids=new Set<string>();
  for(const b of data){
    if(!b.id||ids.has(b.id))throw new Error('Duplicate or missing scan building id'); ids.add(b.id);
    if(!Number.isFinite(b.bottom)||!Number.isFinite(b.top)||b.bottom<0||b.top<=b.bottom)throw new Error(`Invalid building height: ${b.id}`);
    if(!Array.isArray(b.rings)||!b.rings.length||b.rings.some(r=>!Array.isArray(r)||r.length<3||r.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))))throw new Error(`Invalid building polygon: ${b.id}`);
  }
}
function inside(p: number[], r: number[][]): boolean {
  let hit=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++) { const a=r[i],b=r[j]; if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit; }
  return hit;
}
export interface ScanSamples { positions: Float32Array; normals: Float32Array; kinds: Float32Array; effectiveSpacing: number; requestedSpacing: number; count: number; maxHeight: number }
/** Deterministic world lattice, bounded allocation and work per attempt. Heights are metres. */
export function sampleScanSurfaces(data: readonly ScanBuilding[], input: Partial<ScanOptions> = {}): ScanSamples {
  validateScanBuildings(data); const o=normalizeScanOptions(input); const [cx,cz]=o.center;
  let spacing=Math.max(o.spacing,Math.sqrt(Math.PI*o.radius*o.radius/o.count));
  for(let attempt=0;attempt<64;attempt++,spacing*=1.25){
    const pos:number[]=[], normals:number[]=[], kinds:number[]=[], seen=new Set<string>(); let work=0, overflow=false;
    const push=(x:number,y:number,z:number,nx:number,ny:number,nz:number,kind:number)=>{
      if(++work>o.count*32){overflow=true;return;}
      if(Math.hypot(x-cx,z-cz)>o.radius)return;
      const key=[x,y,z].map(v=>Math.round(v*1e5)).join(':');if(seen.has(key))return;seen.add(key);
      if(kinds.length>=o.count){overflow=true;return;}pos.push(x,y,z);normals.push(nx,ny,nz);kinds.push(kind);
    };
    for(let x=Math.ceil((cx-o.radius)/spacing)*spacing;x<=cx+o.radius&&!overflow;x+=spacing)
      for(let z=Math.ceil((cz-o.radius)/spacing)*spacing;z<=cz+o.radius&&!overflow;z+=spacing)push(x,.05,z,0,1,0,0);
    for(const b of data){
      if(overflow)break;
      const xs=b.rings[0].map(p=>p[0]), zs=b.rings[0].map(p=>p[1]);
      const xmin=Math.max(cx-o.radius,Math.min(...xs)),xmax=Math.min(cx+o.radius,Math.max(...xs)),zmin=Math.max(cz-o.radius,Math.min(...zs)),zmax=Math.min(cz+o.radius,Math.max(...zs));
      if(xmin>xmax||zmin>zmax)continue;
      const wall=spacing/o.facadeDensity;
      for(const ring of b.rings){
        for(let i=0;i<ring.length&&!overflow;i++){
          const a=ring[i],b2=ring[(i+1)%ring.length], dx=b2[0]-a[0],dz=b2[1]-a[1],len=Math.hypot(dx,dz);if(len<1e-8)continue;
          const axis=Math.abs(dx)>=Math.abs(dz)?0:1, delta=b2[axis]-a[axis];
          // Clip segment to coverage bounding box before lattice enumeration.
          let lo=0,hi=1;
          for(const [start,d,min,max] of [[a[0],dx,cx-o.radius,cx+o.radius],[a[1],dz,cz-o.radius,cz+o.radius]]){
            if(Math.abs(d)<1e-12){if(start<min||start>max){lo=1;hi=0;}}else{const t1=(min-start)/d,t2=(max-start)/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));}
          }
          if(lo>hi)continue;
          const v1=a[axis]+delta*lo,v2=a[axis]+delta*hi;
          for(let v=(Math.ceil(Math.min(v1,v2)/wall-.5)+.5)*wall;v<=Math.max(v1,v2)&&!overflow;v+=wall){
            const t=(v-a[axis])/delta,x=a[0]+dx*t,z=a[1]+dz*t;
            for(let y=(Math.ceil(b.bottom/wall-.5)+.5)*wall;y<b.top&&!overflow;y+=wall)push(x,y,z,dz/len,0,-dx/len,1);
          }
        }
      }
      for(let x=Math.ceil(xmin/spacing)*spacing;x<=xmax&&!overflow;x+=spacing)
        for(let z=Math.ceil(zmin/spacing)*spacing;z<=zmax&&!overflow;z+=spacing){
          if(++work>o.count*32){overflow=true;break;}
          if(inside([x,z],b.rings[0])&&!b.rings.slice(1).some(r=>inside([x,z],r)))push(x,b.top,z,0,1,0,1);
        }
    }
    if(!overflow)return {positions:new Float32Array(pos),normals:new Float32Array(normals),kinds:new Float32Array(kinds),count:kinds.length,effectiveSpacing:spacing,requestedSpacing:o.spacing,maxHeight:data.reduce((v,b)=>Math.max(v,b.top),0)};
  }
  throw new Error('Scan budget could not be satisfied');
}
