import { MathUtils, PerspectiveCamera, Vector3 } from "three";

export interface CameraAnchor {
  position: Vector3;
  aim: Vector3;
  fov: number;
}

/** Applies a shot from the current pose, including when a transition is reversed. */
export class CameraDirector {
  private readonly aim = new Vector3();
  private previousLayout = "";
  private displayHeight = 0;

  constructor(readonly camera: PerspectiveCamera, initial: CameraAnchor) {
    this.moveTo(initial, 1);
  }

  get distanceToAim() {
    return this.camera.position.distanceTo(this.aim);
  }

  moveTo(anchor: CameraAnchor, blend: number) {
    this.camera.position.lerp(anchor.position, blend);
    this.aim.lerp(anchor.aim, blend);
    this.camera.lookAt(this.aim);
    this.camera.fov = MathUtils.lerp(this.camera.fov, anchor.fov, blend);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  resize(width: number, height: number, displayHeight: number, layout: string) {
    // When leaving the letterboxed review timeline, retain the apparent size
    // of the model until the new shot takes over.
    if (this.previousLayout === "cinematic" && layout !== "cinematic" && this.displayHeight > 0) {
      this.camera.fov = MathUtils.radToDeg(2 * Math.atan(
        Math.tan(MathUtils.degToRad(this.camera.fov / 2)) * displayHeight / this.displayHeight,
      ));
    }
    this.previousLayout = layout;
    this.displayHeight = displayHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
}
