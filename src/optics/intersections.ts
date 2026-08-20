import { OPTICS } from './constants';
import {
  add,
  fromAngle,
  nearestIntersection,
  polygonEdges,
  rayCircleIntersection,
  raySegmentIntersection,
  rotate,
  scale,
} from './geometry';
import type {
  Intersection,
  Lens,
  Mirror,
  OpticalObject,
  OpticalScene,
  Prism,
  RectObject,
  Vec2,
} from './types';

export function mirrorEndpoints(mirror: Mirror): readonly [Vec2, Vec2] {
  const half = scale(fromAngle(mirror.rotation), mirror.length / 2);
  const center = { x: mirror.x, y: mirror.y };
  return [add(center, scale(half, -1)), add(center, half)];
}

export function lensEndpoints(lens: Lens): readonly [Vec2, Vec2] {
  const half = scale(fromAngle(lens.rotation + Math.PI / 2), lens.length / 2);
  const center = { x: lens.x, y: lens.y };
  return [add(center, scale(half, -1)), add(center, half)];
}

export function prismVertices(prism: Prism): readonly Vec2[] {
  const center = { x: prism.x, y: prism.y };
  return [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6].map((angle) =>
    add(center, rotate(scale(fromAngle(angle), prism.size), prism.rotation)),
  );
}

export function rectVertices(rect: RectObject): readonly Vec2[] {
  const center = { x: rect.x, y: rect.y };
  const corners = [
    { x: -rect.width / 2, y: -rect.height / 2 },
    { x: rect.width / 2, y: -rect.height / 2 },
    { x: rect.width / 2, y: rect.height / 2 },
    { x: -rect.width / 2, y: rect.height / 2 },
  ];
  return corners.map((point) => add(center, rotate(point, rect.rotation ?? 0)));
}

function segmentObjectIntersection(
  origin: Vec2,
  direction: Vec2,
  a: Vec2,
  b: Vec2,
  hitType: Intersection['hitType'],
  object: OpticalObject,
): Intersection | null {
  const hit = raySegmentIntersection(origin, direction, a, b);
  return hit ? { ...hit, hitType, objectId: object.id, object } : null;
}

export function findNearestHit(
  scene: OpticalScene,
  origin: Vec2,
  direction: Vec2,
): Intersection | null {
  const candidates: Intersection[] = [];
  const boundaryPoints: readonly Vec2[] = [
    { x: 0, y: 0 },
    { x: scene.board.width, y: 0 },
    { x: scene.board.width, y: scene.board.height },
    { x: 0, y: scene.board.height },
  ];
  for (const [a, b] of polygonEdges(boundaryPoints)) {
    const hit = raySegmentIntersection(origin, direction, a, b);
    if (hit)
      candidates.push({
        ...hit,
        hitType: 'boundary',
        objectId: 'board-boundary',
        object: null,
      });
  }

  for (const object of scene.objects) {
    if (object.type === 'receiver') {
      const hit = rayCircleIntersection(
        origin,
        direction,
        { x: object.x, y: object.y },
        object.radius + OPTICS.receiverHitBias,
      );
      if (hit)
        candidates.push({
          ...hit,
          hitType: 'receiver',
          objectId: object.id,
          object,
        });
    } else if (object.type === 'mirror') {
      const [a, b] = mirrorEndpoints(object);
      const hit = segmentObjectIntersection(origin, direction, a, b, 'mirror', object);
      if (hit) candidates.push(hit);
    } else if (object.type === 'lens') {
      const [a, b] = lensEndpoints(object);
      const hit = segmentObjectIntersection(origin, direction, a, b, 'lens', object);
      if (hit) candidates.push(hit);
    } else {
      const points = object.type === 'prism' ? prismVertices(object) : rectVertices(object);
      for (const [a, b] of polygonEdges(points)) {
        const hit = segmentObjectIntersection(origin, direction, a, b, object.type, object);
        if (hit) candidates.push(hit);
      }
    }
  }
  return nearestIntersection(candidates);
}
