import { Wall } from '../../dist/es/core.js';
import { FloorPlan } from '../../dist/es/floorplan.js';
import * as T from 'three';
const render = new T.WebGLRenderer({ antialias: false });
render.setSize(640, 480);
const scene = new T.Scene();
const cam = new T.OrthographicCamera(-110, 110, 90, -90, 0.1, 600);
cam.position.set(105, 180, 175);
cam.lookAt(105, 0, 75);
scene.add(new T.AmbientLight(0xffffff, 1));
window.bench = (n, cut, batch) => {
  const walls = Array.from({ length: n }, (_, i) => {
    const x = (i % 40) * 5000;
    const z = Math.floor(i / 40) * 6000;
    return {
      id: String(i),
      t: 120,
      a: [x, z],
      b: [x + 4000, z],
      openings: cut ? [{ type: 'door', from: x + 800, to: x + 1700 }] : [],
    };
  });
  const start = performance.now();
  const object = batch
    ? new FloorPlan({
      data: {
        walls,
        rooms: [],
        furniture: [],
        height: 2800,
      },
    })
    : new Wall({
      walls: walls.map((w) => ({
        path: [w.a, w.b].map(([x, z]) => [x / 1000, 0, z / 1000]),
        height: 1.32,
        width: 0.12,
        hole: cut
          ? [
            {
              segment: 0,
              path: [
                [0.8, -0.01],
                [1.7, -0.01],
                [1.7, 1.33],
                [0.8, 1.33],
              ],
            },
          ]
          : [],
      })),
    });
  const build = Math.round(performance.now() - start);
  if (batch) {
    object.children.forEach((c) => (c.visible = c.name === 'walls'));
  }
  scene.add(object);
  const frame = () => {
    render.render(scene, cam);
    render.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4));
  };
  frame();
  const t = performance.now();
  for (let k = 0; k < 3; k++) {
    frame();
  }
  const ms = (performance.now() - t) / 3;
  const { calls, triangles } = render.info.render;
  scene.remove(object);
  object.dispose();
  render.render(scene, cam);
  return {
    n,
    cut,
    batch,
    build,
    calls,
    triangles,
    ms: ms.toFixed(1),
    geometries: render.info.memory.geometries,
  };
};
