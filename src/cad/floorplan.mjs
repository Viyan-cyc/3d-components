// Image evidence uses upright pixels, right/down. The scene uses metres, +X/+Z.
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const pointAt = (a, v, t) => [a[0] + v[0] * t, a[1] + v[1] * t];
const area = (ring) => ring.reduce((sum, p, i) => sum + cross(p, ring[(i + 1) % ring.length]), 0) / 2;
const xyz = ([x, z]) => [x, 0, z];
const requireValid = (ok, reason) => { if (!ok) throw Error(reason); };

// Split at intersections only for room traversal. Keep each wall whole for its openings.
function faces(walls) {
  const vertices = new Map();
  const vertex = (p) => {
    const key = p.map(v => Math.round(v * 1000)).join(',');
    if (!vertices.has(key)) vertices.set(key, { p, edges: [], visited: new Set() });
    return vertices.get(key);
  };
  for (const w of walls) {
    const cuts = [0, 1];
    for (const other of walls) {
      const d = cross(w.v, other.v);
      if (Math.abs(d) < 1e-8) continue;
      const diff = sub(other.a, w.a);
      const t = cross(diff, other.v) / d, u = cross(diff, w.v) / d;
      if (t >= 0 && t <= 1 && u >= -1e-6 && u <= 1.000001) cuts.push(t);
    }
    const points = [...new Set(cuts.sort((a,b) => a-b).map(t => vertex(pointAt(w.a,w.v,t))))];
    for (let i=1; i<points.length; i++) {
      const a=points[i-1], b=points[i];
      requireValid(!a.edges.includes(b),'重叠墙段，请合并后再生成');
      a.edges.push(b); b.edges.push(a);
    }
  }
  requireValid(vertices.size<3000,'图形过密，请先选择户型区域');
  const rooms=[];
  for (const v of vertices.values()) {
    const angle = n => Math.atan2(n.p[1]-v.p[1],n.p[0]-v.p[0]);
    v.edges.sort((a,b)=>angle(a)-angle(b));
  }
  for (const start of vertices.values()) for (const next of start.edges) {
    const ring=[];
    let a=start,b=next;
    while (!a.visited.has(b)) {
      ring.push(a.p); a.visited.add(b);
      const n=b.edges.length;
      [a,b]=[b,b.edges[(b.edges.indexOf(a)+n-1)%n]];
    }
    if (area(ring)>.3) rooms.push({ring, area:area(ring)});
  }
  return rooms;
}

// Even-odd scan strips preserve recesses. No fill under the outer bounding rectangle.
function strips(ring) {
  const rows=[...new Set(ring.map(p=>p[1]))].sort((a,b)=>a-b), boxes=[];
  for (let i=1;i<rows.length;i++) {
    const lo=rows[i-1],hi=rows[i],mid=(lo+hi)/2;
    const edges=ring.flatMap(([x,z],k)=>{
      const [u,v]=ring[(k+1)%ring.length];
      if ((z>mid)===(v>mid)) return [];
      return [(y)=>x+(u-x)*(y-z)/(v-z)];
    }).sort((a,b)=>a(mid)-b(mid));
    for(let k=1;k<edges.length;k+=2){
      const a=edges[k-1],b=edges[k];
      const n=Math.max(1,Math.ceil(Math.max(Math.abs(a(hi)-a(lo)),Math.abs(b(hi)-b(lo)))/.08));
      const depth=(hi-lo)/n;
      for(let j=0;j<n;j++){
        const z=lo+(j+.5)*depth;
        if(b(z)>a(z)+.001) boxes.push({position:xyz([(a(z)+b(z))/2,z]),width:b(z)-a(z),depth});
      }
    }
  }
  return boxes;
}

export function resolveFloorplan(input) {
  const {size,mpp,walls,objects=[],names=[]}=input;
  requireValid(input.version===1 && size?.length===2 && size.every(n=>Number.isInteger(n)&&n>0&&n<=10000)
    && Number.isFinite(mpp)&&mpp>=.001&&mpp<=.1,'无效图片或比例');
  requireValid(Array.isArray(walls)&&walls.length>=1&&walls.length<=300&&objects.length<=300,'墙体证据不足或过密');
  const origin=size.map(n=>n/2);
  const metric=p=>{
    requireValid(Array.isArray(p)&&p.length===2&&p.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=size[i]),'坐标超出图片');
    return sub(p,origin).map(n=>n*mpp);
  };
  const elements=[],trace={},warnings=[];
  const add=(data,ref)=>{
    const id=data.kind+'-'+elements.length;
    elements.push({id,levelId:'L1',...data}); trace[id]={refs:[ref],method:'image'};
    return id;
  };
  const lines=[],segments=[],bayEdges=[];
  const levelHeight=input.levelHeight??2.8;
  requireValid(Number.isFinite(levelHeight)&&levelHeight>0,'层高无效');
  // A polyline is one render wall, but room tracing and overlays need individual runs.
  for(let i=0;i<walls.length;i++){
    const wall=walls[i],{width,role,openings=[]}=wall;
    const ref='wall-'+i,refs=[ref];
    const path=wall.path??[wall.a,wall.b];
    requireValid(Array.isArray(path)&&path.length>=2&&path.length<=301,'墙路径无效 '+ref);
    const points=path.map(metric);
    const height=wall.height??(role==='arc'?1.1:role==='bay'?.84:levelHeight);
    requireValid(Number.isFinite(height)&&height>0&&height<=levelHeight&&Number.isFinite(width)
      &&width*mpp>=.035&&width*mpp<=.8,'墙体尺度异常 '+ref);
    // Older readings store an arc as consecutive short, directed chords.
    if(role==='arc'&&!wall.path&&!openings.length){
      while(i+1<walls.length){
        const next=walls[i+1];
        if(next.role!=='arc'||next.path||next.width!==width||(next.height??1.1)!==height||
          next.openings?.length||distance(points.at(-1),metric(next.a))>1e-6)break;
        refs.push('wall-'+(++i));
        points.push(metric(next.b));
      }
    }
    requireValid(Array.isArray(openings)&&openings.every(o=>Number.isInteger(o.segment??0)
      &&(o.segment??0)>=0&&(o.segment??0)<points.length-1),'开口段号无效 '+ref);
    const wallId=add({kind:'wall',path:points.map(xyz),position:[0,0,0],rotation:[0,0,0],height,width:width*mpp,close:false},ref);
    trace[wallId].refs=refs;
    for(let segment=0;segment<points.length-1;segment++){
      const start=points[segment],end=points[segment+1],v=sub(end,start),length=distance(start,end);
      requireValid(length>.1&&length<120&&lines.length<300,'墙段长度或数量异常 '+ref);
      const holes=openings.filter(o=>(o.segment??0)===segment).sort((p,q)=>p.from-q.from);
      const pixel=p=>p.map((n,k)=>n/mpp+origin[k]);
      segments.push({a:pixel(start),b:pixel(end),openings:holes});
      lines.push({a:start,v});
      if(role==='bay')bayEdges.push({start,end,height});
      let last=0;
      for(const opening of holes){
        const {kind,from,to}=opening;
        requireValid(['door','window'].includes(kind)&&Number.isFinite(from)&&Number.isFinite(to)&&from*mpp>last&&to*mpp<length&&(to-from)*mpp>.18,'开口越界或重叠 '+ref);
        const door=kind==='door',sill=opening.sill??(door?0:.86),h=opening.height??(door?2.12:1.32);
        requireValid(Number.isFinite(sill)&&(door?sill===0:sill>0)&&Number.isFinite(h)&&h>0&&sill+h<height,'开口高度无效 '+ref);
        const id=add({kind,wallId,segment,width:(to-from)*mpp,offset:from*mpp,sill,height:h},ref);
        if(door){
          const motion=opening.motion??(role==='slider'?'sliding':'swing');
          requireValid(['sliding','double','swing'].includes(motion),'未知开门方式 '+ref);
          if(motion!=='swing')trace[id].motion=motion;
          if(motion!=='sliding')trace[id].swing={angle:opening.reverse?1.12:-1.12,closed:pointAt(start,v,to*mpp/length)};
        }
        last=to*mpp;
      }
    }
  }
  const rooms=faces(lines).sort((a,b)=>b.area-a.area);
  requireValid(rooms.length&&rooms.length<=100,'未能确认闭合房间，请复核墙端或补充图像判读');
  const key=p=>p.map(v=>Math.round(v*1000)).join(',');
  const used=new Set(rooms.flatMap(r=>r.ring.map(key)));
  if(lines.some(w=>!used.has(key(w.a))||!used.has(key(pointAt(w.a,w.v,1))))) warnings.push('检测到独立墙段或悬空端点，请复核');
  rooms.forEach((room,i)=>{
    room.name=names[i]||'区域 '+(i+1);
    const vertices=new Set(room.ring.map(key));
    const edges=bayEdges.filter(e=>vertices.has(key(e.start))&&vertices.has(key(e.end)));
    const rise=edges.length>=2?edges[0].height:0;
    if(rise)requireValid(edges.every(e=>e.height===rise),'飘窗台高度不一致');
    for(const box of strips(room.ring)){
      box.position[1]=rise;
      add({kind:'slab',...box,rotation:[0,0,0],thickness:rise||.16},'room-'+i);
    }
  });
  const heights={bed:.58,sofa:.8,table:.75,desk:.75,case:1.9,rug:.02,coffee:.4,plant:1,bench:.48};
  for(const [i,o] of objects.entries()){
    const [x,z]=metric(o.a),[u,v]=metric(o.b);
    requireValid(Object.hasOwn(heights,o.model)&&u>x&&v>z&&Number.isFinite(o.yaw??0),'家具轮廓无效');
    const yaw=o.yaw??0, c=Math.cos(yaw), sn=Math.sin(yaw);
    const corners=[[x,z],[u,z],[u,v],[x,v]].map(([px,pz])=>{
      const cx=(x+u)/2, cz=(z+v)/2;
      return [cx+(px-cx)*c+(pz-cz)*sn,cz-(px-cx)*sn+(pz-cz)*c];
    });
    const inside=([a,b],ring)=>ring.reduce((on,[px,pz],j)=>{
      const [qx,qz]=ring[(j+1)%ring.length];
      return (pz>b)!==(qz>b)&&a<px+(qx-px)*(b-pz)/(qz-pz)?!on:on;
    },false);
    requireValid(rooms.some(r=>corners.every(p=>inside(p,r.ring))),'家具跨墙或超出室内区域 '+i);
    for(const {a,v:dir} of lines){
      const local=([px,pz])=>[(px-(x+u)/2)*c-(pz-(z+v)/2)*sn,(px-(x+u)/2)*sn+(pz-(z+v)/2)*c];
      const p=local(a),q=local(pointAt(a,dir,1));
      let lo=0,hi=1;
      for(const [j,h] of [[0,(u-x)/2],[1,(v-z)/2]]){
        const diff=q[j]-p[j];
        if(Math.abs(diff)<1e-9){if(Math.abs(p[j])>=h) hi=-1;continue}
        const t=(-h-p[j])/diff,k=(h-p[j])/diff;
        lo=Math.max(lo,Math.min(t,k));hi=Math.min(hi,Math.max(t,k));
      }
      requireValid(hi<=lo,'家具与墙线相交 '+i);
    }
    add({kind:'furniture',model:o.model,position:[(x+u)/2,0,(z+v)/2],rotation:[0,o.yaw??0,0],width:u-x,depth:v-z,height:heights[o.model]},'symbol-'+i);
  }
  requireValid(elements.length<=2500,'户型过密，请分区生成');
  return {candidate:{schemaVersion:1,id:'Floorplan',unit:'m',levels:[{id:'L1',name:'户型',height:levelHeight,elevation:0}],elements},
    rooms,segments,trace,warnings,transform:{origin,mpp,axes:'pixel right/down to X/Z'}};
}
