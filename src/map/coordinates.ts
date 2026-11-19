import maplibregl from 'maplibre-gl';
import * as THREE from 'three';

export interface MapFrameTarget {
  /** Camera whose matrices will be driven by MapLibre. */
  camera: THREE.PerspectiveCamera;
  /** Draw the external frame, resetting Three GL state before/after rendering. */
  draw: () => void;
}

/** Local right-handed metre frame: X east, Y up, Z south. */
export function localToMercator(origin: [number, number]): THREE.Matrix4 {
  if (origin.length !== 2 || !origin.every(Number.isFinite) || Math.abs(origin[0]) > 180 || Math.abs(origin[1]) > 85)
    throw new Error('Invalid Mercator origin');
  const point = maplibregl.MercatorCoordinate.fromLngLat(origin, 0);
  const s = point.meterInMercatorCoordinateUnits();
  return new THREE.Matrix4().set(s, 0, 0, point.x, 0, 0, s, point.y, 0, s, 0, point.z, 0, 0, 0, 1);
}

