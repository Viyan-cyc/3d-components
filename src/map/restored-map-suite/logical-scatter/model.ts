export interface ScatterPoint {id:string;x:number;y:number;label?:string}
export interface Marker {key:string;x:number;y:number;ids:string[]}
export function validateData(data:readonly ScatterPoint[]):ScatterPoint[]{
 if(!Array.isArray(data))throw Error('数据必须为数组');const seen=new Set<string>();
 return data.map(p=>{if(!p||typeof p.id!=='string'||!p.id||seen.has(p.id)||![p.x,p.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||(p.label!==undefined&&typeof p.label!=='string'))throw Error('点需唯一ID及0–1逻辑坐标');seen.add(p.id);return {id:p.id,x:p.x,y:p.y,...(p.label===undefined?{}:{label:p.label})};});
}
export const spread=(z:number)=>0.34+(1-(1-z)**3)*1.62;
export function cellSize(z:number,d:number){return z<0.22?0.052*d/28:z<0.4?0.038*d/28:z<0.56?0.026*d/28:null;}
export function cluster(data:readonly ScatterPoint[],target:number,distance:number,minimum:number):Marker[]{
 const cell=cellSize(target,distance),single=(p:ScatterPoint):Marker=>({key:'point:'+p.id,x:p.x,y:p.y,ids:[p.id]});if(cell===null)return data.map(single);
 const bins=new Map<string,ScatterPoint[]>();for(const p of data){const key=`${Math.floor(p.x/cell)}:${Math.floor(p.y/cell)}`;const list=bins.get(key)??[];list.push(p);bins.set(key,list);}
 return [...bins].flatMap(([key,list])=>list.length<minimum?list.map(single):[{key:`cluster:${cell}:${key}`,x:list.reduce((s,p)=>s+p.x,0)/list.length,y:list.reduce((s,p)=>s+p.y,0)/list.length,ids:list.map(p=>p.id).sort()}]);
}
export const PIN_PATH='M12 0C18.6274 0 24 5.37258 24 12C24 17.2034 20.6873 21.6305 16.0565 23.2938C15.8452 23.3697 15.6608 23.5078 15.5363 23.6946L12.832 27.7518C12.4362 28.3456 11.5637 28.3456 11.1679 27.7519L8.46267 23.6945C8.33819 23.5078 8.15383 23.3697 7.94265 23.2938C3.31227 21.6303 0 17.2031 0 12C0 5.37258 5.37258 0 12 0Z';
