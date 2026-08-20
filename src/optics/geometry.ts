import { OPTICS } from './constants';
import type { Intersection, Ray, Vec2 } from './types';

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const subtract = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (v: Vec2, scalar: number): Vec2 => ({
  x: v.x * scalar,
  y: v.y * scalar,
});
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
export const length = (v: Vec2): number => Math.hypot(v.x, v.y);
export const distance = (a: Vec2, b: Vec2): number => length(subtract(a, b));
export const normalize = (v: Vec2): Vec2 => {
  const magnitude = length(v);
  if (!Number.isFinite(magnitude) || magnitude < OPTICS.parallelEpsilon) return { x: 0, y: 0 };
  return scale(v, 1 / magnitude);
};
export const perpendicular = (v: Vec2): Vec2 => ({ x: -v.y, y: v.x });
export const fromAngle = (angle: number): Vec2 => ({ x: Math.cos(angle), y: Math.sin(angle) });
export const angleOf = (v: Vec2): number => Math.atan2(v.y, v.x);
export const rotate = (v: Vec2, angle: number): Vec2 => ({
  x: v.x * Math.cos(angle) - v.y * Math.sin(angle),
  y: v.x * Math.sin(angle) + v.y * Math.cos(angle),
});
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => add(a, scale(subtract(b, a), t));
export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export interface RayHit {
  readonly point: Vec2;
  readonly distance: number;
  readonly normal: Vec2;
}

export function raySegmentIntersection(
  origin: Vec2,
  direction: Vec2,
  a: Vec2,
  b: Vec2,
): RayHit | null {
  const segment = subtract(b, a);
  const denominator = cross(direction, segment);
  if (Math.abs(denominator) < OPTICS.parallelEpsilon) return null;
  const delta = subtract(a, origin);
  const rayDistance = cross(delta, segment) / denominator;
  const segmentT = cross(delta, direction) / denominator;
  if (rayDistance <= OPTICS.epsilon || segmentT < -OPTICS.epsilon || segmentT > 1 + OPTICS.epsilon)
    return null;
  const normal = normalize(perpendicular(segment));
  return {
    point: add(origin, scale(direction, rayDistance)),
    distance: rayDistance,
    normal: dot(direction, normal) > 0 ? scale(normal, -1) : normal,
  };
}

export function rayCircleIntersection(
  origin: Vec2,
  direction: Vec2,
  center: Vec2,
  radius: number,
): RayHit | null {
  const offset = subtract(origin, center);
  const b = 2 * dot(direction, offset);
  const c = dot(offset, offset) - radius * radius;
  const discriminant = b * b - 4 * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const distances = [(-b - root) / 2, (-b + root) / 2].filter((value) => value > OPTICS.epsilon);
  const hitDistance = Math.min(...distances);
  if (!Number.isFinite(hitDistance)) return null;
  const point = add(origin, scale(direction, hitDistance));
  return { point, distance: hitDistance, normal: normalize(subtract(point, center)) };
}

export function polygonEdges(points: readonly Vec2[]): readonly [Vec2, Vec2][] {
  return points.map((point, index) => [point, points[(index + 1) % points.length]!] as const);
}

export function nearestIntersection(intersections: readonly Intersection[]): Intersection | null {
  const sorted = [...intersections].sort((a, b) => {
    if (Math.abs(a.distance - b.distance) > OPTICS.epsilon) return a.distance - b.distance;
    const priority: Record<Intersection['hitType'], number> = {
      receiver: 0,
      mirror: 1,
      prism: 2,
      lens: 3,
      absorber: 4,
      wall: 5,
      boundary: 6,
    };
    const priorityDelta = priority[a.hitType] - priority[b.hitType];
    return priorityDelta || a.objectId.localeCompare(b.objectId);
  });
  return sorted[0] ?? null;
}

export function pointInConvexPolygon(point: Vec2, polygon: readonly Vec2[]): boolean {
  let sign = 0;
  for (const [a, b] of polygonEdges(polygon)) {
    const value = cross(subtract(b, a), subtract(point, a));
    if (Math.abs(value) < OPTICS.epsilon) continue;
    const currentSign = Math.sign(value);
    if (sign === 0) sign = currentSign;
    else if (currentSign !== sign) return false;
  }
  return true;
}

export function quantizedRayKey(ray: Ray, objectId: string): string {
  const qp = OPTICS.quantizePosition;
  const qd = OPTICS.quantizeDirection;
  return [
    objectId,
    ray.band,
    ray.mediumObjectId ?? 'air',
    Math.round(ray.origin.x / qp),
    Math.round(ray.origin.y / qp),
    Math.round(ray.direction.x / qd),
    Math.round(ray.direction.y / qd),
  ].join(':');
}
