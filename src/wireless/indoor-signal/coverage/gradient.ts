export function gradientField(
  unitsPerMeter: number,
  GW: number,
  GH: number,
  CELL: number,
  interior: Uint8Array,
  roomAt: (x: number, y: number) => number,
  apSignalAt: (x: number, y: number) => number,
) {
  const field = new Float32Array(GW * GH),
    tmp = new Float32Array(field.length);
  const rooms = new Int32Array(field.length).fill(-1);
  const offsets = [-CELL / 4, CELL / 4];
  for (let i = 0; i < field.length; i++) {
    if (!interior[i]!) continue;
    const x = ((i % GW) + 0.5) * CELL,
      y = (Math.floor(i / GW) + 0.5) * CELL;
    const room = (rooms[i] = roomAt(x, y));
    let sum = 0,
      count = 0;
    for (const dy of offsets)
      for (const dx of offsets) {
        if (roomAt(x + dx, y + dy) !== room) continue;
        sum += apSignalAt(x + dx, y + dy);
        count++;
      }
    field[i] = count ? sum / count : apSignalAt(x, y);
  }
  const radius = Math.max(1, Math.round((0.48 * unitsPerMeter) / CELL));
  function pass(src: Float32Array, dst: Float32Array, stride: number, length: number) {
    for (let i = 0; i < field.length; i++) {
      if (!interior[i]!) continue;
      const n = Math.floor(i / stride) % length;
      let sum = 0,
        count = 0;
      for (let d = -Math.min(n, radius); d <= Math.min(length - n - 1, radius); d++) {
        const j = i + d * stride;
        if (rooms[j]! === rooms[i]!) {
          sum += src[j]!;
          count++;
        }
      }
      dst[i] = sum / count;
    }
  }
  for (let k = 0; k < 3; k++) {
    pass(field, tmp, 1, GW);
    pass(tmp, field, GW, GH);
  }
  return field;
}
