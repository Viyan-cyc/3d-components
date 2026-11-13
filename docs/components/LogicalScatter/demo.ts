import {LogicalScatter,createLogicalScatterPreset} from '../../../src/scatter';
export function initDemo(canvas:HTMLCanvasElement,ctrl:HTMLElement){
 const host=document.createElement('div');host.style.cssText='position:relative;height:420px;width:100%';canvas.hidden=true;canvas.after(host);
 const p=createLogicalScatterPreset();p.project.mode='demo';const layer=new LogicalScatter(host,p);
 const empty=document.createElement('button');empty.textContent='业务空数据';empty.onclick=()=>layer.update(createLogicalScatterPreset());
 const demo=document.createElement('button');demo.textContent='显式加载演示';demo.onclick=()=>layer.update(p);ctrl.append(empty,demo);
 return ()=>{layer.dispose();host.remove();canvas.hidden=false;empty.remove();demo.remove();};
}
