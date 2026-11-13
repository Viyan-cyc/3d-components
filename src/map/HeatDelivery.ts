import { validate } from './heat-delivery-schema.js';
import { heatFeatures, validateHeatOptions, type MapHeatOptions, type MapHeatRecord } from './MapHeatLayer';
/** Versioned source heat preset. Physical rendering stays in the independent candidate. */
export interface HeatDeliveryPreset {
 formatVersion: 1; componentId: 'map-heatmap';
 design: { renderMode: 'source' | 'physical'; displayMode: 'transparent' | 'reference'; blankThreshold: number;
  colors: string[]; opacities: number[]; blurMultipliers: number[]; ranges: number[];
  radiusScale: number; intensity: number; opacity: number; scaleBlurWithSurfaceArea: boolean; valueRange: [number, number] };
 data: { policy: 'empty' | 'demo' | 'source-fallback'; availability: 'missing' | 'available' | 'unavailable';
  records: unknown[]; target: 'shanghai' | 'beijing'; provenance: 'provided' | 'test-fixture' };
 view: { center: [number, number]; zoom: number; pitch: number; bearing: number; theme: 'light' | 'dark' };
}
/** Pure mapping result; never mutates the active map. */
export interface HeatDeliveryMapping {
 options: MapHeatOptions;
 records: MapHeatRecord[];
 metadata: { reason: 'missing' | 'unavailable' | 'empty' | 'invalid' | 'zero' | null; rejected: number[]; provenance: string };
}
/** Validate a complete heat preset; does not grant permission to use demos as business fallback. */
export function validateHeatDeliveryPreset(value: unknown): HeatDeliveryPreset { return validate(value); }
/** Map source heat to the existing native layer. Explicit reference uses 0 threshold;
 * transparent uses the authored threshold. All-zero normalized data hides the layer.
 * @example
 * const mapped = resolveHeatDelivery(preset, 'traffic');
 * const layer = new MapHeatLayer(map, mapped.options, mapped.records);
 */
export function resolveHeatDelivery(value: unknown, id: string, beforeId?: string): HeatDeliveryMapping {
 const p = validateHeatDeliveryPreset(value), d = p.design;
 if(d.renderMode !== 'source') throw new Error('Physical heat is not the native source profile');
 if(p.data.policy !== 'empty') throw new Error('Business heat must use empty policy; materialize explicit demo data separately');
 const options: MapHeatOptions = { id, ...(beforeId ? {beforeId} : {}), valueRange: [...d.valueRange],
  displayMode:d.displayMode, blankThreshold:d.displayMode==='reference'?0:d.blankThreshold,
  colors:[...d.colors], opacities:[...d.opacities], blurMultipliers:[...d.blurMultipliers],
  radiusScale:d.radiusScale, intensity:d.intensity, opacity:d.opacity, scaleBlurWithSurfaceArea:d.scaleBlurWithSurfaceArea };
 validateHeatOptions(options);
 const records:MapHeatRecord[]=[], rejected:number[]=[];
 if(p.data.availability==='available') for(const [i,item] of p.data.records.entries()) {
  const row=item as Record<string,unknown>;
  const fields=[row?.lng??row?.longitude??row?.lon,row?.lat??row?.latitude,row?.value??row?.count??row?.weight];
  if(fields.some(v=>v==null||typeof v==='boolean'||typeof v==='object'||String(v).trim()==='')) { rejected.push(i);continue; }
  const [lng,lat,amount]=fields.map(Number);
  if(![lng,lat,amount].every(Number.isFinite)||Math.abs(lng)>180||Math.abs(lat)>85.051129||amount<0){rejected.push(i);continue;}
  const recordId=String(row.id??`record_${i}`);
  if(!recordId) throw new Error('Heat record ID must be a nonempty string');
  records.push({id:recordId,lng,lat,value:amount});
 }
 heatFeatures(records,options.valueRange); // Duplicate IDs reject before mutation.
 let reason:HeatDeliveryMapping['metadata']['reason']=p.data.availability==='missing'?'missing':p.data.availability==='unavailable'?'unavailable':records.length?null:p.data.records.length?'invalid':'empty';
 if(records.length&&!records.some(row=>row.value>d.valueRange[0])){records.length=0;reason='zero';}
 return {options,records,metadata:{reason,rejected,provenance:p.data.provenance}};
}
