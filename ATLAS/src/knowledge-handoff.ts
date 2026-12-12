import { MathUtils, Object3D, Quaternion, Vector3 } from "three";
import type { CameraAnchor } from "./camera-director";

export interface DeskPose {
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
}

/** Preserve apparent size while moving between the hall's long lens and the desk. */
export function interpolateAnchor(from: CameraAnchor, to: CameraAnchor, amount: number): CameraAnchor {
  const progress = MathUtils.clamp(amount, 0, 1);
  const position = from.position.clone().lerp(to.position, progress);
  const aim = from.aim.clone().lerp(to.aim, progress);
  const fromSpan = 2 * from.position.distanceTo(from.aim) * Math.tan(MathUtils.degToRad(from.fov / 2));
  const toSpan = 2 * to.position.distanceTo(to.aim) * Math.tan(MathUtils.degToRad(to.fov / 2));
  const span = MathUtils.lerp(fromSpan, toSpan, progress);
  const distance = position.distanceTo(aim);
  return { position, aim, fov: MathUtils.radToDeg(2 * Math.atan(span / (2 * distance))) };
}

/** Align the closed desk with the selected cassette before the lid unfolds. */
export function sourceDeskPose(model: Object3D): DeskPose {
  model.updateWorldMatrix(true, false);
  const scale = model.getWorldScale(new Vector3()).multiplyScalar(5 / 6.8);
  const quaternion = model.getWorldQuaternion(new Quaternion()).multiply(
    new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2),
  );
  const sourceCenter = model.localToWorld(new Vector3(0, 1.85, 0));
  const closedCenter = new Vector3(0, .5, 0).multiply(scale).applyQuaternion(quaternion);
  return { position: sourceCenter.sub(closedCenter), quaternion, scale };
}
