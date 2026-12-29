import { Group } from 'three';
import type { CoverageOptions, CoverageStyle } from '../types';
import type { SignalField } from '../field/SignalField';
import { createIndoorHeatmap } from './index';
import { defaults, validate } from './parameters';

/** Floor-local layer. The host owns the field and advances time in seconds. */
export class SignalCoverage extends Group {
  private layer?: ReturnType<typeof createIndoorHeatmap>;
  private version = -1;
  private style: CoverageStyle;
  private field: SignalField;
  private off: () => void;
  private invalidate?: () => void;
  private dead = false;
  private paused = false;
  constructor({
    field,
    invalidate,
    sampleHeight = 1,
    floorHeight = 0.025,
    mode = defaults.mode,
    duration = defaults.duration,
    dynamic = true,
    particles = true,
    opacity = 1,
  }: CoverageOptions) {
    super();
    this.name = 'SignalCoverage';
    this.field = field;
    this.style = {
      sampleHeight, floorHeight, mode, duration, dynamic, particles, opacity,
    };
    this.setOptions({});
    this.invalidate = invalidate;
    this.off = field.subscribe(() => invalidate?.());
  }

  /** Update the display only. Loss and radius belong to the field. */
  setOptions(patch: Partial<CoverageStyle>) {
    if (this.dead) {
      return;
    }
    const next = { ...this.style, ...patch };
    if (!Number.isFinite(next.floorHeight)) {
      throw new RangeError('Floor height');
    }
    if (next.sampleHeight !== undefined && !Number.isFinite(next.sampleHeight)) {
      throw new RangeError('Invalid sample height');
    }
    validate({ ...defaults, ...next });
    this.style = next;
    // A fade must preserve the raster, animation phase and any pending field refresh.

    const keys = Object.keys(patch);
    if (keys.length === 1 && keys[0] === 'opacity') {
      this.layer?.setOpacity(next.opacity);
    } else {
      this.version = -1;
    }
    this.invalidate?.();
  }

  private refresh() {
    const f = this.field;
    if (this.version === f.revision) {
      return;
    }
    const next = createIndoorHeatmap(
      {
        rooms: f.rooms.map((ring) => ({ ring })),
        aps: [f.source],
        floorY: this.style.floorHeight - 0.017,
        params: { ...defaults, ...this.style, maxRadius: f.range },
      },
      (x, z) => f.sample(x, z, this.style.sampleHeight),
    );
    if (this.layer) {
      next.seek(this.layer.progress);
    }
    this.layer?.dispose();
    this.layer = next;
    this.add(next.group);
    this.version = f.revision;
  }

  play() {
    if (this.dead) {
      return;
    }
    this.paused = false;
    this.invalidate?.();
  }

  pause() {
    this.paused = true;
  }

  replay() {
    if (this.dead) {
      return;
    }
    this.refresh();
    this.layer.restart();
    this.play();
  }

  tick(dt: number) {
    if (this.dead || !this.visible) {
      return false;
    }
    this.refresh();
    if (!this.paused && Number.isFinite(dt)) {
      this.layer?.tick(dt);
    }
    return this.needsFrame;
  }

  get needsFrame() {
    return (
      !this.dead &&
      this.visible &&
      (this.version !== this.field.revision || (!this.paused && Boolean(this.layer?.playing)))
    );
  }

  get progress() {
    return this.layer?.progress ?? 0;
  }

  dispose() {
    if (this.dead) {
      return;
    }
    this.dead = true;
    this.off();
    this.layer?.dispose();
    this.layer = undefined;
    this.removeFromParent();
  }
}
