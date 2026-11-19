import * as THREE from 'three';
import {SurfaceParticleScan} from '../../../src/map';
import {createScene} from '../../shared/scene-setup';
import {panel} from '../../shared/restored-controls';
export function initDemo(canvas:HTMLCanvasElement,ctrl:HTMLElement){
 const {renderer,scene,camera,resize}=createScene(canvas),ui=panel(ctrl);
 camera.far=2000;camera.updateProjectionMatrix();
 camera.position.set(230,210,270);camera.lookAt(0,35,0);
 const boxes:THREE.Mesh[]=[];const buildings=[];
 for(let i=0;i<6;i++){const x=(i%3-1)*55,z=(Math.floor(i/3)-.5)*65,height=30+i*13;
 const box=new THREE.Mesh(new THREE.BoxGeometry(34,height,34),new THREE.MeshStandardMaterial({color:0xdadfe4}));box.position.set(x,height/2,z);scene.add(box);boxes.push(box);
 buildings.push({rings:[[[x-17,z-17],[x+17,z-17],[x+17,z+17],[x-17,z+17],[x-17,z-17]] as [number,number][]],height});}
 const scan=new SurfaceParticleScan(()=>{},{enabled:true,centerX:0,centerZ:0,radius:240,spacing:4});scene.add(scan);scan.setData({buildings,meshes:[]});
 ui.check('enabled','显示扫光',()=>scan.getOptions().enabled,v=>scan.setOptions({enabled:v}));
 ui.range('period','周期',3,24,.5,()=>scan.getOptions().period,v=>scan.setOptions({period:v}),'s');
 ui.range('size','粒子大小',1,10,.1,()=>scan.getOptions().size,v=>scan.setOptions({size:v}),'px');
 ui.button('pause','暂停',()=>scan.pause());ui.button('play','继续',()=>scan.play());ui.button('restart','重播',()=>scan.restart());ui.info('几何验证示例；实际地图接入由attachSurfaceParticleScan提供。');ui.sync();
 let frame=0,last=performance.now(),disposed=false;const observer=new ResizeObserver(resize);observer.observe(canvas.parentElement!);
 const draw=(now:number)=>{if(disposed)return;scan.setFrame(1,renderer.getPixelRatio(),canvas.width,canvas.height,true);scan.tick(Math.max(0,Math.min(.1,(now-last)/1000)));last=now;renderer.render(scene,camera);frame=requestAnimationFrame(draw);};frame=requestAnimationFrame(draw);
 return ()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();scan.dispose();for(const box of boxes){box.geometry.dispose();(box.material as THREE.Material).dispose();}renderer.dispose();};
}
