import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createScreenLabel } from '../../../src/labels';
import { createScene } from '../../shared/scene-setup';
export function initDemo(canvas: HTMLCanvasElement, ctrl: HTMLElement) {
  const {renderer,scene,camera,resize}=createScene(canvas);
  const orbit=new OrbitControls(camera,canvas);orbit.target.set(0,1,0);orbit.update();
  const box=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:'#7b9bab'}));scene.add(box);
  let label=createScreenLabel({text:'设备 A',widthPx:180,heightPx:48});label.position.y=1;scene.add(label);
  ctrl.innerHTML='<p>滚轮拉远后，标签仍保持指定屏幕尺寸。</p><label>标签宽度 <input data-width type="range" min="80" max="240" value="180"></label><label>相机距离 <input data-distance type="range" min="3" max="25" value="8"></label><label><input data-visible type="checkbox" checked>显示标签</label>';
  ctrl.querySelector<HTMLInputElement>('[data-width]')!.oninput=e=>{const visible=label.visible;label.dispose();label=createScreenLabel({text:'设备 A',widthPx:+(e.target as HTMLInputElement).value,heightPx:48});label.position.y=1;label.visible=visible;scene.add(label);};
  ctrl.querySelector<HTMLInputElement>('[data-distance]')!.oninput=e=>{const direction=camera.position.clone().sub(orbit.target).normalize();camera.position.copy(orbit.target).addScaledVector(direction,+(e.target as HTMLInputElement).value);orbit.update();};
  ctrl.querySelector<HTMLInputElement>('[data-visible]')!.onchange=e=>{label.visible=(e.target as HTMLInputElement).checked;};
  let frame=0;const draw=()=>{resize();orbit.update();renderer.render(scene,camera);frame=requestAnimationFrame(draw);};draw();
  return ()=>{cancelAnimationFrame(frame);orbit.dispose();label.dispose();box.geometry.dispose();box.material.dispose();renderer.dispose();};
}
