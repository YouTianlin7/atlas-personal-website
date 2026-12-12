import { MathUtils, Vector2, Vector3 } from "three";
import type { CameraAnchor } from "./camera-director";
import { settlingWave, smooth } from "./motion.ts";
import { archiveFraming } from "./viewport-layout.ts";

const worldUp = new Vector3(0, 1, 0);
const { lerp, degToRad, radToDeg } = MathUtils;

interface PassagePose {
  turn: number;
  spread: number;
}

/** Follow the rail itself, so a held drag, a fling and a key press share a shot. */
export class ArchivePassage {
  private lastLane?: number;
  private pose: PassagePose = { turn: 0, spread: 0 };

  sample(lane: number, elapsed: number, enabled: boolean): Readonly<PassagePose> | undefined {
    const previous = this.lastLane;
    this.lastLane = enabled ? lane : undefined;
    if (!enabled || previous === undefined || elapsed <= 0 || elapsed > 0.5) {
      this.pose.turn = this.pose.spread = 0;
      return;
    }

    // Measure against real time, but limit the change of pose on a missed frame.
    const speed = (lane - previous) / elapsed;
    const turn = Math.tanh(speed / 1.4);
    const dt = Math.min(elapsed, 0.05);
    this.pose.turn = lerp(this.pose.turn, turn, 1 - Math.exp(-dt * 9));
    // Keep the frame open through a reversal while the signed turn crosses zero.
    this.pose.spread = lerp(this.pose.spread, Math.abs(turn), 1 - Math.exp(-dt * 6));
    if (this.pose.spread < 0.0001 && Math.abs(this.pose.turn) < 0.0001) {
      this.pose.turn = this.pose.spread = 0;
      return;
    }
    return this.pose;
  }
}

export function initialArchiveAnchor(): CameraAnchor {
  return {
    position: new Vector3(-62.26, 35.98, 43.28),
    aim: new Vector3(-0.5, 1.1, 0.4),
    fov: 6.15,
  };
}

/** Skim the live rows with a short lens, then climb and brake into the hall.
 * Position, aim and lens all finish at the unmodified interactive anchor. */
export function archiveOpeningAnchor(rest: CameraAnchor, progress: number): CameraAnchor {
  const time = MathUtils.clamp(progress, 0, 1) * 7;
  const rush = smooth((time - .35) / 1.8);
  const climb = smooth((time - .4) / 1.65);
  const settle = smooth((time - 2) / 5);
  const direction = rest.position.clone().sub(rest.aim);
  const restingDistance = direction.length();
  const restingYaw = Math.atan2(-direction.x, direction.z);
  const restingElevation = Math.asin(direction.y / restingDistance);
  const yaw = lerp(lerp(degToRad(87), degToRad(67), smooth(time / 2.5)), restingYaw, settle);
  const elevation = lerp(lerp(degToRad(7), degToRad(39), climb), restingElevation, settle);
  const distance = lerp(28, restingDistance, smooth((time - 1.8) / 5.2));
  const restingSpan = 2 * restingDistance * Math.tan(degToRad(rest.fov / 2));
  const span = restingSpan * lerp(1.25, 1, settle);
  const aim = rest.aim.clone().add(new Vector3(7 * (1 - rush), 0, -34 * (1 - rush)));
  // Portrait framing shifts the resting aim down for the copy below it. The
  // near-ground entrance keeps one world altitude in either orientation.
  aim.y = lerp(-1.7, rest.aim.y, climb);
  direction.set(-Math.sin(yaw) * Math.cos(elevation), Math.sin(elevation), Math.cos(yaw) * Math.cos(elevation));
  return {
    position: aim.clone().addScaledVector(direction, distance),
    aim,
    fov: radToDeg(2 * Math.atan(span / (2 * distance))),
  };
}

interface ArchiveShot {
  shot: number;
  detail: number;
  cinematic: boolean;
  atlasLook: boolean;
  width: number;
  height: number;
  layout: string;
  model: Vector3;
  pointer?: Vector2;
  passage?: Readonly<PassagePose>;
  shelf?: boolean;
  shelfFocusX?: number;
  portal?: number;
  core?: Vector3;
}

/** The archive supplies a shot for its current film frame or selected object.
 * CameraDirector handles the interpolation from the previously rendered pose. */
export function archiveCameraAnchor(frame: ArchiveShot): CameraAnchor {
  const { shot, detail, cinematic, width, height, layout, model, pointer, atlasLook } = frame;
  const orbit = smooth((shot - 22.6) / 1.6);
  const settle = smooth((shot - 24.25) / 2.25);
  let yaw = degToRad(89 - 22 * orbit - (atlasLook ? 19 : 8) * settle);
  let elevation = degToRad(
    3 + 40 * smooth((shot - 21.96) / 0.22) - 8 * orbit - (atlasLook ? 11 : 16) * settle,
  );
  const span = lerp(lerp(10.8, 10.3, orbit), atlasLook ? 8.55 : 7.33, settle);
  const openingAspect = cinematic && layout === "opening" ? width / height / (16 / 9) : 1;
  const openingSpan = (value: number) => value / Math.min(1, openingAspect);
  let distance = lerp(lerp(28 + 7 * orbit, 140, settle), 72, detail);
  const aim = new Vector3(
    -1.091,
    lerp(-2.55 + 0.4 * orbit, -0.045, settle),
    lerp(2.48, 0.481, settle),
  );
  if (cinematic) {
    const earlyTurn = smooth((shot - 27.3) / 1.3);
    const finalTurn = smooth((shot - 28.6) / 5.4);
    yaw -= degToRad(9 * earlyTurn + 32 * finalTurn);
    elevation -= degToRad(1.5 * earlyTurn + 3.7 * finalTurn);
  } else if (frame.shelf) {
    yaw = degToRad(16);
    elevation = degToRad(15);
    distance = lerp(80, 72, detail);
  } else if (frame.passage) {
    yaw += degToRad(1.8 * frame.passage.turn);
    elevation += degToRad(0.75 * frame.passage.spread);
  }
  const direction = new Vector3(
    -Math.sin(yaw) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(yaw) * Math.cos(elevation),
  );
  if (!cinematic) direction.lerp(new Vector3(-0.277, 0.238, 0.931), detail).normalize();
  const right = new Vector3().crossVectors(worldUp, direction).normalize();
  const up = new Vector3().crossVectors(direction, right).normalize();

  let verticalSpan: number;
  if (cinematic) {
    const pan = smooth((shot - 25.4) / 0.95);
    aim.addScaledVector(right, -2.05 * (1 - pan) * smooth((shot - 24.2) / 0.8));
    verticalSpan = openingSpan(lerp(span, 5.9, detail));
    if (shot >= 25.05) {
      // The reference track specifies the anchor of the cassette in screen
      // coordinates. Carry it from the neighboring column into inspection.
      const closeUp = shot > 27.3;
      const close = smooth((shot - 27.3) / 6.7);
      const turn = smooth((shot - 27.3) / 1.25);
      const slide = smooth((shot - 25.4) / 1.05);
      const screenX = closeUp ? lerp(518 - 98 * turn, 618, close) : lerp(840, 518, slide);
      const screenY = closeUp ? lerp(296 + 34 * turn, 287, close) : lerp(340, 288, slide);
      const pixelScale = 1080 / (closeUp ? verticalSpan : openingSpan(span));
      const anchor = model.clone().add(new Vector3(-2.5, 3.7, 0));
      anchor.addScaledVector(right, -(screenX - 960) * openingAspect / pixelScale);
      anchor.addScaledVector(up, -(540 - screenY) / pixelScale);
      aim.lerp(anchor, closeUp ? smooth((shot - 27.3) / 0.5) : smooth((shot - 25.05) / 0.35));
    }
  } else {
    const framing = archiveFraming(width, height, span, detail, layout === "compact");
    verticalSpan = framing.span * (1 + 0.07 * (frame.passage?.spread ?? 0));
    if (frame.shelf) {
      const shelfSpan = framing.portrait
        ? Math.max(7.2, 7.3 * height / width)
        : Math.max(8.15, 10.2 * height / width);
      verticalSpan = lerp(shelfSpan, framing.span, detail);
    }
    const pixelScale = height / verticalSpan;
    if (frame.shelf) {
      aim.set(framing.portrait ? 0 : frame.shelfFocusX ?? 0, -1.78, -2.17);
      aim.addScaledVector(right, (framing.portrait ? 0 : 0.16) * width / pixelScale);
      aim.addScaledVector(up, (framing.portrait ? -0.15 : -0.015) * verticalSpan);
    } else if (framing.portrait) {
      // Independent of the live wave so camera tracking cannot cancel the lift.
      aim.set(0, -4.6 + settlingWave(0, 26.56) + 0.4 + 1.85, -2.17);
      aim.addScaledVector(up, (framing.previewY - 0.5) * height / pixelScale);
    }
    const selected = model.clone().add(new Vector3(0, 1.85, 0));
    selected.addScaledVector(right, (0.5 - framing.detailX) * width / pixelScale);
    selected.addScaledVector(up, (framing.detailY - 0.5) * height / pixelScale);
    aim.lerp(selected, detail);
    if (frame.passage) aim.addScaledVector(right, 0.18 * frame.passage.turn);
    if (frame.portal && frame.core) {
      // The card clears its neighbours before the lens moves through the iris.
      const travel = smooth((frame.portal - 0.2) / 0.8);
      aim.lerp(frame.core, smooth((frame.portal - 0.04) / 0.78));
      direction.lerp(new Vector3(-0.035, 0.035, 1).normalize(), travel).normalize();
      distance = lerp(distance, 12, travel);
      verticalSpan *= Math.pow(0.52 / verticalSpan, travel);
    }
  }

  const position = aim.clone().addScaledVector(direction, distance);
  if (!cinematic && pointer) {
    position.x += pointer.x * 0.12;
    position.y -= pointer.y * 0.12;
  }
  return { position, aim, fov: radToDeg(2 * Math.atan(verticalSpan / (2 * distance))) };
}
