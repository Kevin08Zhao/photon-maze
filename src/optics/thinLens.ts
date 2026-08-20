import { angleOf, clamp, dot, fromAngle, normalize, perpendicular, scale } from './geometry';
import type { Vec2 } from './types';

export function applyThinLens(
  incident: Vec2,
  hitOffsetFromCenter: Vec2,
  lensAxisAngle: number,
  focalLength: number,
): Vec2 {
  const forward = fromAngle(lensAxisAngle);
  const travelSign = dot(incident, forward) >= 0 ? 1 : -1;
  const propagationAxis = scale(forward, travelSign);
  const localUp = perpendicular(propagationAxis);
  const height = dot(hitOffsetFromCenter, localUp);
  const thetaIn = Math.atan2(
    dot(incident, localUp),
    Math.max(0.001, dot(incident, propagationAxis)),
  );
  const safeFocal = Math.sign(focalLength || 1) * Math.max(24, Math.abs(focalLength));
  const thetaOut = clamp(thetaIn - height / safeFocal, -0.82, 0.82);
  return normalize(fromAngle(angleOf(propagationAxis) + thetaOut));
}
