import type { MapRuntime } from '../../src/map';
/** First reveal only: keep the stock style offscreen until the designer style has rendered. */
export function revealDesignerMap(runtime: MapRuntime, host: HTMLElement): () => void {
  let frames = 0;
  const cancel = () => runtime.map.off('render', onRender);
  const onRender = () => {
    frames++;
    if (frames >= 2 && runtime.map.isStyleLoaded() && runtime.map.areTilesLoaded()) {
      host.style.visibility = 'visible';
      cancel();
    } else if (frames < 2) runtime.requestFrame();
  };
  runtime.map.on('render', onRender);
  runtime.requestFrame();
  return cancel;
}
