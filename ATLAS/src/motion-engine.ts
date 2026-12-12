import { baselineSelectionWave, rippleEnvelope, selectionFold } from "./motion.ts";

interface Cell {
  row: number;
  lane: number;
}
interface Pulse extends Cell {
  time: number;
}
interface Crest extends Cell {
  height: number;
}

/** Owns the animation clock and transient wave history for a spatial scene. */
export class MotionEngine {
  time = 0;
  private active: Pulse[] = [];
  private folds: Crest[] = [];
  private gain = 0;

  constructor(
    private readonly wave = baselineSelectionWave,
    private readonly deferred = false,
  ) {}

  get pulses(): readonly Readonly<Pulse>[] { return this.active; }

  resume(time: number) {
    const paused = Math.max(0, time - this.time);
    this.time = time;
    for (const pulse of this.active) pulse.time += paused;
    return paused;
  }

  step(time: number) {
    const elapsed = Math.max(0, time - this.time || 0.016);
    this.time = time;
    this.active = this.active.filter(pulse => time - pulse.time < 3.2);
    return { elapsed, dt: Math.min(elapsed, 0.05) };
  }

  emit(cell: Cell) {
    this.active.push({ ...cell, time: this.time });
    this.active = this.active.slice(-6);
  }

  clear() {
    this.active = [];
    this.folds = [];
  }

  rebase(shift: Cell) {
    for (const pulse of this.active) {
      pulse.lane -= shift.lane;
      pulse.row -= shift.row;
    }
  }

  prepareSelection(gain: number) {
    this.gain = gain;
    this.folds = gain > 0.001 ? this.active.flatMap(pulse =>
      selectionFold(this.time - pulse.time).map(crest => ({
        lane: pulse.lane + crest.lane,
        row: pulse.row + crest.row,
        height: crest.height,
      })),
    ) : [];
  }

  selectionHeight(row: number, lane: number): number {
    let ripple = 0;
    for (const pulse of this.active) {
      const distance = Math.hypot(row - pulse.row, (lane - pulse.lane) * 2.2);
      const age = this.time - pulse.time;
      ripple += this.wave(distance, age) * (this.deferred ? rippleEnvelope(distance, age) : 1);
    }
    let foldHeight = 0;
    for (const crest of this.folds) {
      const across = (lane - crest.lane) / 0.62;
      const along = (row - crest.row) / 1.35;
      if (Math.abs(across) < 3 && Math.abs(along) < 3) {
        foldHeight += crest.height * Math.exp(-0.5 * (across * across + along * along));
      }
    }
    return Math.max(-0.6, Math.min(0.6, ripple + foldHeight)) * this.gain;
  }
}
