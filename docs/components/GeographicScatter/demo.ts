import 'maplibre-gl/dist/maplibre-gl.css';
import {MapExperience,GeographicScatter} from '../../../src/map';
import {stageFor,panel} from '../../shared/restored-controls';
export function initDemo(canvas:HTMLCanvasElement,ctrl:HTMLElement){
 const stage=stageFor(canvas),ui=panel(ctrl),host=new MapExperience({container:stage,style:'https://tiles.openfreemap.org/styles/liberty',center:[121.49517,31.24194],zoom:15.5,pitch:48,mode:'3d'});
 const data=Array.from({length:45},(_,i)=>({id:String(i),lng:121.49517+(i%9)*.0003,lat:31.24194-Math.floor(i/9)*.0003}));
 const scatter=new GeographicScatter(host.map,{data});
 ui.range('pointRadius','点半径',2,8,.2,()=>scatter.getConfig().options?.pointRadius??3.4,v=>scatter.setOptions({pointRadius:v}),'px');
 ui.check('visible','显示散点',()=>scatter.getConfig().visible!==false,v=>scatter.setVisible(v));
 ui.button('empty','业务空数据',()=>scatter.setData([]));ui.button('restore','恢复演示',()=>scatter.setData(data));ui.info('经纬度模拟数据；地图需要联网。');ui.sync();
 const observer=new ResizeObserver(()=>host.resize());observer.observe(stage);
 return ()=>{observer.disconnect();scatter.dispose();host.dispose();};
}
