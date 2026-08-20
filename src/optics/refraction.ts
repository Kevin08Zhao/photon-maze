import { clamp, dot, normalize, scale, add } from './geometry';
import { reflect } from './reflection';
import type { Vec2 } from './types';

export interface RefractionResult {
  readonly direction: Vec2;
  readonly totalInternalReflection: boolean;
}

export function refract(
  incident: Vec2,
  outwardNormal: Vec2,
  fromIndex: number,
  toIndex: number,
): RefractionResult {
  const direction = normalize(incident);
  let normal = normalize(outwardNormal);
  if (dot(direction, normal) > 0) normal = scale(normal, -1);
  const eta = fromIndex / toIndex;
  const cosIncident = clamp(-dot(direction, normal), -1, 1);
  const sinTransmittedSquared = eta * eta * (1 - cosIncident * cosIncident);
  if (sinTransmittedSquared > 1) {
    return { direction: reflect(direction, normal), totalInternalReflection: true };
  }
  const cosTransmitted = Math.sqrt(Math.max(0, 1 - sinTransmittedSquared));
  return {
    direction: normalize(
      add(scale(direction, eta), scale(normal, eta * cosIncident - cosTransmitted)),
    ),
    totalInternalReflection: false,
  };
}
