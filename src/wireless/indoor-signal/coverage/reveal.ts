import type { Raster } from './raster';
import type { Point } from './field';
// drawBootHeat phase 2. Keep the reference timeline offset for deterministic particles.
export const reveal = (
  ctx: CanvasRenderingContext2D,
  raster: Raster,
  ap: Point,
  p: number,
  particles: boolean,
) => {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  const radius = raster.radius * p;
  if (p >= 1) {
    ctx.drawImage(raster.canvas, 0, 0);
    return;
  }
  if (radius > 0.5) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(ap.x, ap.y, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(raster.canvas, 0, 0, width, height);
    ctx.restore();
  }
  if (particles) {
    raster.particles(ctx, 14 + 1.6 * p, p, ap.x, ap.y, radius);
  }
};
