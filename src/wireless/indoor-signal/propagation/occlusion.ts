import * as T from 'three';
export const bind = (meshes: readonly T.Mesh[], cleanup: (() => void)[]) => {
  if (!meshes.length) {
    return;
  }
  const m = new T.MeshBasicMaterial({
    colorWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  for (const wall of meshes) {
    const proxy = new T.Mesh(wall.geometry, m);
    proxy.raycast = () => {};
    proxy.renderOrder = 50;
    wall.add(proxy);
    cleanup.push(() => proxy.removeFromParent());
  }
  cleanup.push(() => m.dispose());
};
