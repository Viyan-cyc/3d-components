export type XZ = readonly number[];
export interface Plan {
  rooms: { ring: XZ[] }[];
  aps: XZ[];
  floorY?: number;
}
const finite = (p: XZ) => p.length === 2 && p.every(Number.isFinite);
export const inside = ([x, z]: XZ, ring: XZ[]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i];
    const [c, d] = ring[j];
    if ((b > z) !== (d > z) && x < ((c - a) * (z - b)) / (d - b) + a) {
      hit = !hit;
    }
  }
  return hit;
};
export type Point = { x: number; y: number };
export type RasterPlan = ReturnType<typeof checkPlan>;
export const checkPlan = (plan: Plan) => {
  const points = plan.rooms.flatMap((r) => r.ring);
  if (
    !points.length ||
    !points.every(finite) ||
    plan.rooms.some((r) => r.ring.length < 3) ||
    !Number.isFinite(plan.floorY ?? 0)
  ) {
    throw Error('户型轮廓无效');
  }
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const left = Math.min(...xs);
  const top = Math.min(...zs);
  const dx = Math.max(...xs) - left;
  const dz = Math.max(...zs) - top;
  if (!(dx > 0 && dz > 0)) {
    throw Error('户型范围无效');
  }
  const u = Math.min(62.5, 1500 / Math.max(dx, dz));
  const center = { x: 15 - left * u, y: 15 - top * u };
  const map = (p: XZ) => ({ x: p[0] * u + center.x, y: p[1] * u + center.y });
  return {
    width: Math.ceil((dx * u) / 5) * 5 + 30,
    height: Math.ceil((dz * u) / 5) * 5 + 30,
    center,
    unitsPerMeter: u,
    floorY: plan.floorY ?? 0,
    rooms: plan.rooms.map((r) => ({ ring: r.ring.map(map) })),
    aps: plan.aps.map(map),
  };
};
