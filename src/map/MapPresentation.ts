import type { Map as LibreMap, LayerSpecification } from 'maplibre-gl';
import { MapExperience } from './map-experience.js';
export type MapSurfaceId = 'building' | 'road' | 'water' | 'ground' | 'greenery';
export interface MapSurfaceDescriptor {
    id: string;
    parentId?: string;
    color: string;
    visible: boolean;
    colorEditable: boolean;
}
export interface MapSurfaceOverride {
    color?: string;
    visible?: boolean;
}
export interface MapLayerRule {
    category: MapSurfaceId;
    layerIds?: string[];
    sourceLayers?: string[];
    types?: string[];
}
export interface MapPresentationState {
    theme: 'light' | 'dark';
    overrides: Record<string, MapSurfaceOverride>;
    view: '2d' | '3d';
    pitch: number;
}
export interface MapPresentationOptions extends Partial<MapPresentationState> {
    layerMapping?: MapLayerRule[];
}
const ids: MapSurfaceId[] = ['building', 'road', 'water', 'ground', 'greenery'];
const property: Record<string, string> = { fill: 'fill-color', line: 'line-color', background: 'background-color', 'fill-extrusion': 'fill-extrusion-color' };
export function validateLayerMapping(rules?: MapLayerRule[]) {
    if (rules === undefined)
        return;
    if (!Array.isArray(rules))
        throw new Error('Invalid layer mapping');
    for (const r of rules)
        if (!r || !ids.includes(r.category) || !['layerIds', 'sourceLayers', 'types'].some(k => (r as any)[k]?.length) || ['layerIds', 'sourceLayers', 'types'].some(k => (r as any)[k] !== undefined && (!Array.isArray((r as any)[k]) || !(r as any)[k].every((v: unknown) => typeof v === 'string' && v.length))))
            throw new Error('Invalid layer mapping rule');
}
export function validatePresentationState(s: MapPresentationState) {
    if (!s || !['light', 'dark'].includes(s.theme) || !['2d', '3d'].includes(s.view) || !Number.isFinite(s.pitch) || s.pitch < 0 || s.pitch > 80 || !s.overrides || Array.isArray(s.overrides) || typeof s.overrides !== 'object')
        throw new Error('Invalid map presentation state');
    for (const [id, v] of Object.entries(s.overrides))
        if (!/^(building|road|water|ground|greenery)(:(volume|area|edge|shadow|base))?$/.test(id) || !v || typeof v !== 'object' || Array.isArray(v) || (v.color !== undefined && !/^#[0-9a-f]{6}$/i.test(v.color)) || (v.visible !== undefined && typeof v.visible !== 'boolean'))
            throw new Error('Invalid surface override');
}
/** Owns presentation only. Dispose restores touched style properties and removes owned resources.
 * @example
 * const presentation = new MapPresentation(map, { theme: 'light' });
 * presentation.updateSurface('building', { color: '#ffffff' });
 * presentation.dispose();
 */
export class MapPresentation {
    private state: MapPresentationState;
    private engine?: MapExperience;
    private disposed = false;
    private applying = false;
    private styleLoading = false;
    private rules?: MapLayerRule[];
    private originals = new Map<string, {
        method: string;
        args: any[];
    }>();
    private ownedLayers = new Set<string>();
    private ownedSources = new Set<string>();
    private painted = new Set<string>();
    private hidden = new Map<string, any>();
    private themed = new Map<string, {
        color: any;
        visible: any;
    }>();
    private facade: LibreMap;
    private baseLayerIds = new Set<string>();
    private map: LibreMap;
    constructor(map: LibreMap, options: MapPresentationOptions = {}) {
        this.map = map;
        this.state = { theme: options.theme ?? 'light', overrides: structuredClone(options.overrides ?? {}), view: options.view ?? '3d', pitch: options.pitch ?? 45 };
        validatePresentationState(this.state);
        validateLayerMapping(options.layerMapping);
        this.rules = structuredClone(options.layerMapping);
        this.captureBaseLayers();
        const self = this;
        this.facade = new Proxy(map, { get(target, key) {
                const fn = (target as any)[key];
                if (typeof fn !== 'function')
                    return fn;
                return (...args: any[]) => {
                    const method = String(key);
                    if (method === 'getStyle') {
                        const style = target.getStyle();
                        return { ...style, layers: style.layers?.filter(l => self.baseLayerIds.has(l.id) || self.ownedLayers.has(l.id)) };
                    }
                    if (['setPaintProperty', 'setLayoutProperty', 'setLayerZoomRange', 'setFilter', 'setLight', 'setSky'].includes(method))
                        self.remember(method, args);
                    if (method === 'addLayer' && !target.getLayer(args[0].id))
                        self.ownedLayers.add(args[0].id);
                    if (method === 'addSource' && !target.getSource(args[0]))
                        self.ownedSources.add(args[0]);
                    return fn.apply(target, args);
                };
            } });
        if (!this.rules && ((map.getStyle().layers ?? []).some(l => /^sh-(shadow|building|rounded)/.test(l.id)) || Object.keys(map.getStyle().sources ?? {}).some(id => /^sh-(shadow|building|rounded)/.test(id))))
            throw new Error('Map presentation layer ID conflict');
        this.map.on('styledataloading', this.startStyle);
        this.map.on('style.load', this.beforeStyle);
        try {
            // The default adapter retains the existing OpenMapTiles presentation algorithms.
            // Explicit mappings use only mapped surfaces, avoiding assumptions about another provider.
            if (!this.rules)
                this.engine = new MapExperience(this.facade, { themeMode: this.state.theme, viewMode: this.state.view, pitch: this.state.pitch });
            this.map.on('style.load', this.afterStyle);
            this.map.on('styledata', this.applyOverrides);
            this.refreshTheme();
        }
        catch (error) {
            this.dispose();
            throw error;
        }
    }
    private remember(method: string, args: any[]) {
        if (this.disposed)
            return;
        const key = JSON.stringify([method, ...args.slice(0, method === 'setPaintProperty' || method === 'setLayoutProperty' ? 2 : method === 'setLight' || method === 'setSky' ? 0 : 1)]);
        if (this.originals.has(key))
            return;
        const m = this.map as any;
        let restore: any[];
        if (method === 'setPaintProperty' || method === 'setLayoutProperty')
            restore = [args[0], args[1], structuredClone(m[method === 'setPaintProperty' ? 'getPaintProperty' : 'getLayoutProperty'](args[0], args[1]) ?? null)];
        else if (method === 'setLayerZoomRange') {
            const l = this.map.getStyle().layers?.find(l => l.id === args[0]);
            restore = [args[0], l?.minzoom ?? 0, l?.maxzoom ?? 24];
        }
        else if (method === 'setFilter')
            restore = [args[0], structuredClone(m.getFilter(args[0]) ?? null)];
        else
            restore = [structuredClone(m[method === 'setLight' ? 'getLight' : 'getSky']() ?? {})];
        this.originals.set(key, { method, args: restore });
    }
    private captureBaseLayers() { this.baseLayerIds = new Set((this.map.getStyle().layers ?? []).filter(l => (l.type as string) !== 'custom' && l.type !== 'heatmap' && !l.id.startsWith('a3d_')).map(l => l.id)); }
    private startStyle = () => { this.styleLoading = true; };
    private beforeStyle = () => { this.styleLoading = false; this.captureBaseLayers(); this.originals.clear(); this.ownedLayers.clear(); this.ownedSources.clear(); this.themed.clear(); this.painted.clear(); this.hidden.clear(); };
    private afterStyle = () => { this.refreshTheme(); };
    private category(l: LayerSpecification): MapSurfaceId | undefined {
        if ((l.type as string) === 'custom' || l.type === 'symbol' || l.type === 'heatmap' || l.id.startsWith('a3d_heat_'))
            return;
        const source = 'source-layer' in l ? l['source-layer'] : '';
        if (this.rules)
            return this.rules.find(r => (!r.layerIds || r.layerIds.includes(l.id)) && (!r.sourceLayers || r.sourceLayers.includes(source ?? '')) && (!r.types || r.types.includes(l.type)))?.category;
        if (!this.baseLayerIds.has(l.id) && !this.ownedLayers.has(l.id))
            return;
        const name = l.id.toLowerCase();
        if (name.startsWith('sh-shadow') || source === 'building' || name.includes('building'))
            return 'building';
        if (/water|river|ocean|canal/.test(name + ' ' + source))
            return 'water';
        if (/park|grass|wood|forest|landcover/.test(name + ' ' + source))
            return 'greenery';
        if (/road|highway|bridge|tunnel|transportation/.test(name + ' ' + source))
            return 'road';
        if (l.type === 'background' || /landuse|land/.test(source ?? ''))
            return 'ground';
    }
    private part(l: LayerSpecification) { return l.id.startsWith('sh-shadow') ? 'shadow' : l.type === 'fill-extrusion' ? 'volume' : l.type === 'background' ? 'base' : l.type === 'line' && /casing|outline|border/.test(l.id) ? 'edge' : 'area'; }
    private colors() { return MapExperience.prototype.themeValues(this.state.theme); }
    private refreshTheme() {
        if (this.disposed || this.styleLoading)
            return;
        this.applying = true;
        try {
            // Remove previous overrides before capturing the next theme's effective values.
            for (const [id, b] of this.themed) {
                const l = this.map.getStyle().layers?.find(l => l.id === id);
                if (!l)
                    continue;
                if (property[l.type])
                    this.facade.setPaintProperty(id, property[l.type], b.color);
                this.facade.setLayoutProperty(id, 'visibility', b.visible);
            }
            if (this.engine) {
                this.engine.state.viewMode = this.state.view;
                this.engine.state.pitch = this.state.pitch;
                this.engine.applyThemeMode(this.state.theme);
            }
            else
                for (const l of this.map.getStyle().layers ?? []) {
                    const c = this.category(l);
                    if (c && property[l.type])
                        this.facade.setPaintProperty(l.id, property[l.type], this.colors()[c === 'greenery' ? 'green' : c]);
                }
            this.themed.clear();
            this.painted.clear();
            this.hidden.clear();
            for (const l of this.map.getStyle().layers ?? [])
                if (this.category(l))
                    this.themed.set(l.id, { color: property[l.type] ? structuredClone(this.map.getPaintProperty(l.id, property[l.type]) ?? null) : null, visible: this.map.getLayoutProperty(l.id, 'visibility') ?? 'visible' });
        }
        finally {
            this.applying = false;
        }
        this.applyOverrides();
        this.map.triggerRepaint();
    }
    private applyOverrides = () => {
        if (this.applying || this.disposed || this.styleLoading)
            return;
        this.applying = true;
        try {
            for (const l of this.map.getStyle().layers ?? []) {
                const c = this.category(l);
                if (!c)
                    continue;
                const parent = this.state.overrides[c], child = this.state.overrides[`${c}:${this.part(l)}`], base = this.themed.get(l.id);
                if (!base)
                    continue;
                const hide = parent?.visible === false || child?.visible === false;
                if (hide) {
                    if (!this.hidden.has(l.id))
                        this.hidden.set(l.id, this.map.getLayoutProperty(l.id, 'visibility') ?? 'visible');
                    if (this.map.getLayoutProperty(l.id, 'visibility') !== 'none')
                        this.facade.setLayoutProperty(l.id, 'visibility', 'none');
                }
                else if (this.hidden.has(l.id)) {
                    this.facade.setLayoutProperty(l.id, 'visibility', this.hidden.get(l.id));
                    this.hidden.delete(l.id);
                }
                const override = child?.color ?? parent?.color;
                if (property[l.type] && this.part(l) !== 'shadow' && (override !== undefined || this.painted.has(l.id))) {
                    const color = override ?? base.color;
                    if (JSON.stringify(this.map.getPaintProperty(l.id, property[l.type]) ?? null) !== JSON.stringify(color))
                        this.facade.setPaintProperty(l.id, property[l.type], color);
                    if (override !== undefined)
                        this.painted.add(l.id);
                    else
                        this.painted.delete(l.id);
                }
            }
        }
        finally {
            this.applying = false;
        }
    };
    getState() { return structuredClone(this.state); }
    listSurfaces(): MapSurfaceDescriptor[] {
        return ids.flatMap(id => {
            const layers = (this.map.getStyle().layers ?? []).filter(l => this.category(l) === id);
            if (!layers.length)
                return [];
            const value = (key: string, parentId?: string): MapSurfaceDescriptor => ({ id: key, parentId, color: this.state.overrides[key]?.color ?? this.state.overrides[id]?.color ?? String(this.colors()[id === 'greenery' ? 'green' : id]), visible: this.state.overrides[id]?.visible !== false && this.state.overrides[key]?.visible !== false, colorEditable: !key.endsWith(':shadow') });
            return [value(id), ...Array.from(new Set(layers.map(l => this.part(l)))).map(part => value(`${id}:${part}`, id))];
        });
    }
    applyState(state: MapPresentationState) { this.assertActive(); validatePresentationState(state); this.state = structuredClone(state); this.refreshTheme(); }
    setTheme(theme: 'light' | 'dark') { this.applyState({ ...this.getState(), theme }); }
    updateSurface(id: string, patch: MapSurfaceOverride) { this.assertActive(); const next = this.getState(); next.overrides[id] = { ...next.overrides[id], ...patch }; if (!id.includes(':'))
        for (const [key, value] of Object.entries(next.overrides))
            if (key.startsWith(id + ':')) {
                if (patch.color !== undefined)
                    delete value.color;
                if (patch.visible !== undefined && !key.endsWith(':shadow'))
                    delete value.visible;
            } validatePresentationState(next); this.state = next; this.applyOverrides(); this.map.triggerRepaint(); }
    private assertActive() { if (this.disposed)
        throw new Error('Map presentation disposed'); }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.map.off('styledataloading', this.startStyle);
        this.map.off('style.load', this.beforeStyle);
        this.map.off('style.load', this.afterStyle);
        this.map.off('styledata', this.applyOverrides);
        this.engine?.dispose();
        for (const id of [...this.ownedLayers].reverse())
            if (this.map.getLayer(id))
                this.map.removeLayer(id);
        for (const id of this.ownedSources)
            if (this.map.getSource(id))
                this.map.removeSource(id);
        for (const { method, args } of [...this.originals.values()].reverse())
            if (method === 'setLight' || method === 'setSky' || this.map.getLayer(args[0]))
                (this.map as any)[method](...args);
        this.map.triggerRepaint();
    }
}
