import type { P } from '../types';
export const inside = (x: number, z: number, ring: P[]) => {
  let odd = false;
  for (let j = ring.length - 1, i = 0; i < ring.length; j = i++) {
    const [u, v] = ring[i];
    const [a, b] = ring[j];
    if ((v > z) !== (b > z) && x < u + ((a - u) * (z - v)) / (b - v)) {
      odd = !odd;
    }
  }
  return odd;
};
