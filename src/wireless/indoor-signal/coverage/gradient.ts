/* eslint-disable no-continue -- Reject non-intersecting samples early in the original numeric loops. */

export const gradientField = (
  unitsPerMeter: number,
  gridWidth: number,
  gridHeight: number,
  cell: number,
  interior: Uint8Array,
  roomAt: (x: number, y: number) => number,
  apSignalAt: (x: number, y: number) => number,
) => { // eslint-disable-line max-params -- Preserve the original raster API and closure.
  const field = new Float32Array(gridWidth * gridHeight);
  const tmp = new Float32Array(field.length);
  const rooms = new Int32Array(field.length).fill(-1);
  const offsets = [-cell / 4, cell / 4];
  for (let i = 0; i < field.length; i++) {
    if (!interior[i]) {
      continue;
    }
    const x = ((i % gridWidth) + 0.5) * cell;
    const y = (Math.floor(i / gridWidth) + 0.5) * cell;
    const room = roomAt(x, y);
    rooms[i] = room;
    let sum = 0;
    let count = 0;
    for (const dy of offsets) {
      for (const dx of offsets) {
        if (roomAt(x + dx, y + dy) !== room) {
          continue;
        }
        sum += apSignalAt(x + dx, y + dy);
        count++;
      }
    }
    field[i] = count ? sum / count : apSignalAt(x, y);
  }
  const radius = Math.max(1, Math.round((0.48 * unitsPerMeter) / cell));
  const pass = (src: Float32Array, dst: Float32Array, stride: number, length: number) => {
    for (let i = 0; i < field.length; i++) {
      if (!interior[i]) {
        continue;
      }
      const n = Math.floor(i / stride) % length;
      let sum = 0;
      let count = 0;
      for (let d = -Math.min(n, radius); d <= Math.min(length - n - 1, radius); d++) {
        const j = i + d * stride;
        if (rooms[j] === rooms[i]) {
          sum += src[j];
          count++;
        }
      }
      dst[i] = sum / count;
    }
  };
  for (let k = 0; k < 3; k++) {
    pass(field, tmp, 1, gridWidth);
    pass(tmp, field, gridWidth, gridHeight);
  }
  return field;
};
