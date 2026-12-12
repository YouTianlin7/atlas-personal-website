import { MathUtils } from "three";

const { clamp } = MathUtils;

/** Shared dimensions make the moving hardware's clearances testable. */
export const dossierMechanics = {
  coverHalfWidth: 2.5,
  coverTravel: 3.82,
  railHalfLength: 2.29,
  extensionHalfLength: 2.21,
  runnerHalfLength: 2.18,
  runnerBack: .135,
  rollerFront: .134,
  railY: 1.61,
} as const;

export function dossierRailPose(slide: number) {
  const travel = clamp(slide, 0, dossierMechanics.coverTravel);
  return { slide: travel, extension: travel / 2 };
}
