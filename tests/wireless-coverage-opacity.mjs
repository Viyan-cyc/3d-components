import assert from 'node:assert/strict';
import { SignalCoverage, SignalField } from '@a3d/a3d-components/wireless';

// Count real field samples and Three.js resources without a graphics context.
// This canvas stub deliberately makes no assertions about rendered pixels.
const original = globalThis.document;
function createElement(tag) {
  assert.equal(tag, 'canvas');
  const canvas = { getContext: () => ctx };
  const ctx = { canvas, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
  for (const op of [
    'arc', 'beginPath', 'clearRect', 'clip', 'closePath', 'drawImage', 'fill', 'fillRect',
    'lineTo', 'moveTo', 'putImageData', 'quadraticCurveTo', 'restore', 'save', 'stroke',
  ]) ctx[op] = () => {};
  return canvas;
}

function verify(mode) {
  const field = new SignalField({
    rooms: [[[0, 0], [3, 0], [3, 2], [0, 2]]], source: [1, 1], walls: [], zones: [],
  });
  let samples = 0;
  const sample = field.sample.bind(field);
  field.sample = (...args) => { samples++; return sample(...args); };
  const layer = new SignalCoverage({ field, mode, duration: 2 });
  const floor = () => layer.getObjectByProperty('isMesh', true);
  try {
    layer.setOptions({ opacity: 0 });
    layer.tick(0.5);
    assert.ok(samples > 0);
    const mesh = floor();
    const { material } = mesh;
    const { map } = material;
    const version = map.version;
    assert.equal(material.opacity, 0);
    layer.pause();
    samples = 0;
    for (let i = 0; i < 120; i++) {
      const opacity = Math.min(i, 119 - i) / 59;
      layer.setOptions({ opacity });
      layer.tick(0.016);
      assert.ok(mesh === floor() && material === mesh.material && map === material.map);
      assert.equal(material.opacity, opacity);
    }
    assert.equal(map.version, version);
    assert.equal(samples, 0);
    assert.equal(layer.progress, 0.25);
    assert.throws(() => layer.setOptions({ opacity: NaN }));
    assert.equal(material.opacity, 0);
    field.setSource([2, 1]);
    layer.setOptions({ opacity: 0.4 });
    layer.tick(0);
    assert.ok(samples > 0);
    assert.equal(floor().material.opacity, 0.4);
    samples = 0;
    layer.setOptions({ opacity: 0.3, sampleHeight: 1.5 });
    layer.setOptions({ opacity: 0.8 });
    layer.tick(0);
    assert.ok(samples > 0);
    assert.equal(floor().material.opacity, 0.8);
    assert.equal(layer.progress, 0.25);
  } finally {
    layer.dispose();
    field.dispose();
  }
}

try {
  globalThis.document = { createElement };
  verify('gradient');
  verify('step');
} finally {
  if (original === undefined) delete globalThis.document;
  else globalThis.document = original;
}
