import assert from 'node:assert/strict';
import { SignalCoverage, SignalField } from '@a3d/a3d-components/wireless';

// Count real field samples and Three.js resources without a graphics context.
// This canvas stub deliberately makes no assertions about rendered pixels.
const original = globalThis.document;
const createElement = (tag) => {
  assert.equal(tag, 'canvas');
  const canvas = { getContext: () => ctx };
  const ctx = { canvas, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
  for (const op of [
    'arc', 'beginPath', 'clearRect', 'clip', 'closePath', 'drawImage', 'fill', 'fillRect',
    'lineTo', 'moveTo', 'putImageData', 'quadraticCurveTo', 'restore', 'save', 'stroke',
  ]) {
    ctx[op] = () => undefined;
  }
  return canvas;
};

const verify = (mode) => {
  const field = new SignalField({
    rooms: [[[0, 0], [3, 0], [3, 2], [0, 2]]], source: [1, 1], walls: [], zones: [],
  });
  const frames = 120;
  const step = 0.016;
  const elapsed = 0.5;
  const progress = 0.25;
  const dim = 0.4;
  const bright = 0.8;
  let samples = 0;
  const sample = field.sample.bind(field);
  field.sample = (...args) => {
    samples++; return sample(...args);
  };
  const layer = new SignalCoverage({ field, mode, duration: 2 });
  const floor = () => layer.getObjectByProperty('isMesh', true);
  try {
    layer.setOptions({ opacity: 0 });
    layer.tick(elapsed);
    assert.ok(samples > 0);
    const mesh = floor();
    const { material } = mesh;
    const { map } = material;
    const version = map.version;
    assert.equal(material.opacity, 0);
    layer.pause();
    samples = 0;
    for (let i = 0; i < frames; i++) {
      const opacity = Math.min(i, frames - 1 - i) / (frames / 2 - 1);
      layer.setOptions({ opacity });
      layer.tick(step);
      assert.ok(mesh === floor() && material === mesh.material && map === material.map);
      assert.equal(material.opacity, opacity);
    }
    assert.equal(map.version, version);
    assert.equal(samples, 0);
    assert.equal(layer.progress, progress);
    assert.throws(() => layer.setOptions({ opacity: NaN }));
    assert.equal(material.opacity, 0);
    field.setSource([2, 1]);
    layer.setOptions({ opacity: 0.4 });
    layer.tick(0);
    assert.ok(samples > 0);
    assert.equal(floor().material.opacity, dim);
    samples = 0;
    layer.setOptions({ opacity: 0.3, sampleHeight: 1.5 });
    layer.setOptions({ opacity: 0.8 });
    layer.tick(0);
    assert.ok(samples > 0);
    assert.equal(floor().material.opacity, bright);
    assert.equal(layer.progress, progress);
  } finally {
    layer.dispose();
    field.dispose();
  }
};

try {
  globalThis.document = { createElement };
  verify('gradient');
  verify('step');
} finally {
  if (original === undefined) {
    delete globalThis.document;
  } else {
    globalThis.document = original;
  }
}
