export interface MotionCounters {
  drawCalls: number;
  rendererPrograms?: number;
  rendererMemory?: { geometries: number; textures: number };
}

interface Distribution {
  samples: number;
  p50: number;
  p95: number;
  max: number;
}

export interface MotionProfileResult extends Distribution {
  interaction: string;
  startedAt: number;
  duration: number;
  windowMs: number;
  status: "complete" | "superseded" | "capacity";
  framesOver33: number;
  framesOver50: number;
  firstFrameDelay: number;
  jsFrameCost: Distribution;
  // These are sampled at the existing HUD cadence, not per-frame GPU peaks.
  sampledCounters: {
    cadence: "existing-1s-stats";
    samples: number;
    drawCalls: number;
    programs: number;
    geometries: number;
    textures: number;
  };
}

interface Recording {
  interaction: string;
  startedAt: number;
  intervals: number[];
  costs: number[];
  firstFrameDelay: number;
  sampledCounters: MotionProfileResult["sampledCounters"];
}

const round = (n: number) => Math.round(n * 100) / 100;
const distribution = (values: number[]): Distribution => {
  const sorted = [...values].sort((a, b) => a - b);
  const quantile = (fraction: number) => round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ?? 0);
  return { samples: values.length, p50: quantile(.5), p95: quantile(.95), max: round(sorted.at(-1) ?? 0) };
};

/** DEV-only caller: bounded whole-interaction samples, including the first stall. */
export class MotionProfile {
  readonly windowMs: number;
  private readonly capacity: number;
  private recording?: Recording;
  private lastFrame?: number;
  private latest: MotionProfileResult | null = null;
  private previous: MotionProfileResult | null = null;
  private cancelled: "hidden" | null = null;

  constructor(windowMs = 2500, capacity = 1024) {
    this.windowMs = windowMs;
    this.capacity = capacity;
  }

  start(interaction: string, now: number) {
    if (this.recording) this.finish(now, "superseded");
    this.cancelled = null;
    this.recording = {
      interaction, startedAt: now, intervals: [], costs: [], firstFrameDelay: 0,
      sampledCounters: { cadence: "existing-1s-stats", samples: 0, drawCalls: 0, programs: 0, geometries: 0, textures: 0 },
    };
  }

  /** Call on every visible rAF, including when idle, to retain the pre-click baseline. */
  frame(timestamp: number, jsCost: number, wallNow: number) {
    const previousFrame = this.lastFrame;
    this.lastFrame = timestamp;
    const recording = this.recording;
    if (!recording) return false;
    if (!recording.intervals.length) recording.firstFrameDelay = Math.max(0, wallNow - jsCost - recording.startedAt);
    // The full first interval includes synchronous work in the click handler.
    const interval = Math.max(0, timestamp - (previousFrame ?? recording.startedAt));
    recording.intervals.push(interval);
    recording.costs.push(Math.max(0, jsCost));
    // Finish at a rAF boundary, so work that stalls the last measured callback
    // still appears in the next interval rather than only in JS cost.
    if (timestamp - recording.startedAt >= this.windowMs) return this.finish(wallNow, "complete");
    if (recording.intervals.length >= this.capacity) return this.finish(wallNow, "capacity");
    return false;
  }

  observeCounters(stats: MotionCounters) {
    const counters = this.recording?.sampledCounters;
    if (!counters) return;
    counters.samples++;
    counters.drawCalls = Math.max(counters.drawCalls, stats.drawCalls);
    counters.programs = Math.max(counters.programs, stats.rendererPrograms ?? 0);
    counters.geometries = Math.max(counters.geometries, stats.rendererMemory?.geometries ?? 0);
    counters.textures = Math.max(counters.textures, stats.rendererMemory?.textures ?? 0);
  }

  cancelHidden() {
    const changed = Boolean(this.recording);
    this.recording = undefined;
    this.lastFrame = undefined;
    if (changed) this.cancelled = "hidden";
    return changed;
  }

  snapshot() {
    return {
      windowMs: this.windowMs,
      active: this.recording ? { interaction: this.recording.interaction, startedAt: this.recording.startedAt, samples: this.recording.intervals.length } : null,
      latest: this.latest,
      previous: this.previous,
      cancelled: this.cancelled,
    };
  }

  private finish(now: number, status: MotionProfileResult["status"]) {
    const recording = this.recording;
    if (!recording) return false;
    this.previous = this.latest;
    this.latest = {
      interaction: recording.interaction, startedAt: round(recording.startedAt),
      duration: round(Math.max(0, now - recording.startedAt)), windowMs: this.windowMs, status,
      ...distribution(recording.intervals),
      framesOver33: recording.intervals.filter(interval => interval > 33).length,
      framesOver50: recording.intervals.filter(interval => interval > 50).length,
      firstFrameDelay: round(recording.firstFrameDelay),
      jsFrameCost: distribution(recording.costs),
      sampledCounters: { ...recording.sampledCounters },
    };
    this.recording = undefined;
    return true;
  }
}
