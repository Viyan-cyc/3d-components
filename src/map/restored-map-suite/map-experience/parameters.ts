export interface MapParameters {
 ground: string;
 road: string;
 roadOutline: string;
 roadOutlineWidth: number;
 water: string;
 green: string;
 greenParkOpacity: number;
 greenWoodOpacity: number;
 greenGrassOpacity: number;
 greenOtherOpacity: number;
 districts: boolean;
 placeColor: string;
 roadMajorColor: string;
 roadMinorColor: string;
 roadLabelDensity: number;
 labelHalo: string;
 labelSize: number;
 skyColor: string;
 road3DDarken: number;
 building: string;
 buildingGlow: number;
 buildingShadeStrength: number;
 buildingGradient: number;
 buildingTopLight: number;
 buildingBottomLight: number;
 buildingFillLight: number;
 buildingEdgeShadow: number;
 lightColor: string;
 intensity: number;
 azimuth: number;
 altitude: number;
 pearlColor: string;
 pearlBrightness: number;
 pearlGlow: number;
 pearlRoughness: number;
 pearlFillLight: number;
 pearlLightMatch: number;
 shadow: boolean;
 shadowColor: string;
 shadowStrength: number;
 shadowRange: number;
 shadowSoftness: number;
}
export const themes: Record<"light"|"dark",MapParameters> = {"light": {"ground": "#EFF2F6", "road": "#EAEDF1", "roadOutline": "#EFF2F6", "roadOutlineWidth": 0, "water": "#CEE3FD", "green": "#86EA61", "greenParkOpacity": 0.5, "greenWoodOpacity": 0.49, "greenGrassOpacity": 0.28, "greenOtherOpacity": 0.42, "districts": false, "placeColor": "#C2C2C2", "roadMajorColor": "#9E9E9E", "roadMinorColor": "#999999", "roadLabelDensity": 0.05, "labelHalo": "#FFFFFF", "labelSize": 0.65, "skyColor": "#C2E3FF", "road3DDarken": 0.05, "building": "#FFFFFF", "buildingGlow": 1, "buildingShadeStrength": 0.2, "buildingGradient": 0.35, "buildingTopLight": 1, "buildingBottomLight": 1, "buildingFillLight": 1, "buildingEdgeShadow": 1, "lightColor": "#FFFFFF", "intensity": 0, "azimuth": 164, "altitude": 45, "pearlColor": "#FFFFFF", "pearlBrightness": 4, "pearlGlow": 0.02, "pearlRoughness": 0.92, "pearlFillLight": 0, "pearlLightMatch": 1, "shadow": true, "shadowColor": "#777A7E", "shadowStrength": 0.04, "shadowRange": 3.35, "shadowSoftness": 0}, "dark": {"ground": "#2B2B2B", "road": "#34383C", "roadOutline": "#34383C", "roadOutlineWidth": 0, "water": "#384657", "green": "#689556", "greenParkOpacity": 0.5, "greenWoodOpacity": 0.49, "greenGrassOpacity": 0.28, "greenOtherOpacity": 0.42, "districts": false, "placeColor": "#A6A6A6", "roadMajorColor": "#8F8F8F", "roadMinorColor": "#5C5C5C", "roadLabelDensity": 0.05, "labelHalo": "#4F4F4F", "labelSize": 0.65, "skyColor": "#396184", "road3DDarken": 0.05, "building": "#2B2D31", "buildingGlow": 0.5, "buildingShadeStrength": 0.71, "buildingGradient": 0.28, "buildingTopLight": 0.9, "buildingBottomLight": 0.85, "buildingFillLight": 0.65, "buildingEdgeShadow": 0.5, "lightColor": "#FFFFFF", "intensity": 0, "azimuth": 164, "altitude": 45, "pearlColor": "#2B2D31", "pearlBrightness": 4, "pearlGlow": 1, "pearlRoughness": 1, "pearlFillLight": -1, "pearlLightMatch": 1, "shadow": true, "shadowColor": "#3C3F44", "shadowStrength": 0.04, "shadowRange": 3.35, "shadowSoftness": 0}};
export interface Control {key:keyof MapParameters;label:string;type:string;unit:string;min?:number;max?:number;step?:number;}
export const controls:Control[]=[{"key": "ground", "label": "地面", "type": "color", "unit": "sRGB"}, {"key": "road", "label": "道路", "type": "color", "unit": "sRGB"}, {"key": "roadOutline", "label": "道路描边", "type": "color", "unit": "sRGB"}, {"key": "roadOutlineWidth", "label": "描边粗细", "type": "range", "unit": "倍率", "min": 0.0, "max": 2.0, "step": 0.05}, {"key": "water", "label": "水域", "type": "color", "unit": "sRGB"}, {"key": "green", "label": "绿地", "type": "color", "unit": "sRGB"}, {"key": "greenParkOpacity", "label": "公园不透明度", "type": "range", "unit": "0–1", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "greenWoodOpacity", "label": "林地不透明度", "type": "range", "unit": "0–1", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "greenGrassOpacity", "label": "草地不透明度", "type": "range", "unit": "0–1", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "greenOtherOpacity", "label": "其他绿地不透明度", "type": "range", "unit": "0–1", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "districts", "label": "区界线", "type": "checkbox", "unit": "开关"}, {"key": "placeColor", "label": "行政文字", "type": "color", "unit": "sRGB"}, {"key": "roadMajorColor", "label": "主干道文字", "type": "color", "unit": "sRGB"}, {"key": "roadMinorColor", "label": "次干道文字", "type": "color", "unit": "sRGB"}, {"key": "roadLabelDensity", "label": "道路文字数量", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "labelHalo", "label": "文字描边色", "type": "color", "unit": "sRGB"}, {"key": "labelSize", "label": "字号倍率", "type": "range", "unit": "倍率", "min": 0.6, "max": 1.8, "step": 0.05}, {"key": "skyColor", "label": "天空", "type": "color", "unit": "sRGB"}, {"key": "road3DDarken", "label": "3D道路加深", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "building", "label": "建筑", "type": "color", "unit": "sRGB"}, {"key": "buildingGlow", "label": "材质发光", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "buildingShadeStrength", "label": "暗面强度", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "buildingGradient", "label": "暗面上下渐变", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "buildingTopLight", "label": "顶部光照", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "buildingBottomLight", "label": "底部补光", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "buildingFillLight", "label": "暗面补光", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "buildingEdgeShadow", "label": "建筑层次", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "lightColor", "label": "光照颜色", "type": "color", "unit": "sRGB"}, {"key": "intensity", "label": "明暗对比", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "azimuth", "label": "光照方位", "type": "range", "unit": "°", "min": 0.0, "max": 360.0, "step": 1.0}, {"key": "altitude", "label": "光照高度", "type": "range", "unit": "°", "min": 0.0, "max": 90.0, "step": 1.0}, {"key": "pearlColor", "label": "地标颜色", "type": "color", "unit": "sRGB"}, {"key": "pearlBrightness", "label": "地标亮度", "type": "range", "unit": "倍率", "min": 0.0, "max": 4.0, "step": 0.01}, {"key": "pearlGlow", "label": "地标发光", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "pearlRoughness", "label": "地标粗糙度", "type": "range", "unit": "倍率", "min": 0.35, "max": 1.0, "step": 0.01}, {"key": "pearlFillLight", "label": "地标暗部补光", "type": "range", "unit": "倍率", "min": -1.0, "max": 1.0, "step": 0.01}, {"key": "pearlLightMatch", "label": "地标光影同步", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "shadow", "label": "投影开关", "type": "checkbox", "unit": "开关"}, {"key": "shadowColor", "label": "投影颜色", "type": "color", "unit": "sRGB"}, {"key": "shadowStrength", "label": "投影浓度", "type": "range", "unit": "倍率", "min": 0.0, "max": 1.0, "step": 0.01}, {"key": "shadowRange", "label": "投影范围", "type": "range", "unit": "倍率", "min": 0.5, "max": 4.0, "step": 0.05}, {"key": "shadowSoftness", "label": "投影虚化", "type": "range", "unit": "倍率", "min": 0.0, "max": 2.0, "step": 0.01}];
export function normalize(input:unknown,base:MapParameters=themes.light):MapParameters {
 if(!input || typeof input!=='object' || Array.isArray(input))throw Error('参数必须为对象');
 const raw=input as Record<string,unknown>;
 if(Object.keys(raw).some(k=>!controls.some(c=>c.key===k)))throw Error('包含未知参数');
 const result={...base,...raw};
 for(const c of controls){const v=result[c.key];if(c.type==='color'){if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))throw Error(c.label+'需要六位颜色');}
 else if(c.type==='checkbox'){if(typeof v!=='boolean')throw Error(c.label+'需要布尔值');}
 else if(typeof v!=='number'||!Number.isFinite(v)||v<c.min!||v>c.max!)throw Error(c.label+'超出范围');}
 return result;
}
