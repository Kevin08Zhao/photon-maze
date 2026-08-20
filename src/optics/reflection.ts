import { dot, normalize, scale, subtract } from './geometry';
import type { Vec2 } from './types';

export function reflect(incident: Vec2, surfaceNormal: Vec2): Vec2 {
  const normal = normalize(surfaceNormal);
  return normalize(subtract(incident, scale(normal, 2 * dot(incident, normal))));
}
