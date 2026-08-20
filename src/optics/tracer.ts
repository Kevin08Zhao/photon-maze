import { OPTICS } from './constants';
import {
  add,
  fromAngle,
  length,
  normalize,
  perpendicular,
  quantizedRayKey,
  scale,
} from './geometry';
import { findNearestHit } from './intersections';
import { addReceiverContribution, evaluateReceiver, type ReceiverAccumulator } from './receivers';
import { reflect } from './reflection';
import { refract } from './refraction';
import { applyThinLens } from './thinLens';
import type {
  Emitter,
  Lens,
  Mirror,
  OpticalScene,
  Prism,
  Ray,
  RaySegment,
  Receiver,
  TerminationReason,
  TraceResult,
} from './types';

function emitterRays(emitter: Emitter): Ray[] {
  const direction = fromAngle(emitter.rotation);
  const normal = perpendicular(direction);
  const rayCount = Math.max(1, Math.min(7, Math.round(emitter.rayCount ?? 1)));
  const spacing = emitter.raySpacing ?? 12;
  const bandIntensity = emitter.intensity / emitter.spectrum.length;
  return emitter.spectrum.flatMap((band) =>
    Array.from({ length: rayCount }, (_, index) => {
      const offset = (index - (rayCount - 1) / 2) * spacing;
      return {
        id: `${emitter.id}:${band}:${index}`,
        origin: add({ x: emitter.x, y: emitter.y }, scale(normal, offset)),
        direction,
        band,
        intensity: bandIntensity / rayCount,
        mediumIndex: OPTICS.airIndex,
        depth: 0,
      } satisfies Ray;
    }),
  );
}

function continuedRay(
  ray: Ray,
  hitPoint: Ray['origin'],
  direction: Ray['direction'],
  changes: Partial<Ray>,
): Ray {
  const normalizedDirection = normalize(direction);
  const base: Ray = {
    id: ray.id,
    origin: add(hitPoint, scale(normalizedDirection, OPTICS.epsilon * 2)),
    direction: normalizedDirection,
    band: ray.band,
    intensity: ray.intensity,
    mediumIndex: ray.mediumIndex,
    mediumObjectId: ray.mediumObjectId,
    depth: ray.depth + 1,
  };
  return { ...base, ...changes };
}

function traceSingleRay(
  initialRay: Ray,
  scene: OpticalScene,
  segments: RaySegment[],
  receiverValues: ReceiverAccumulator,
): boolean {
  let ray = initialRay;
  const visited = new Set<string>();
  for (let step = 0; step <= OPTICS.maxDepth; step += 1) {
    if (ray.intensity < OPTICS.intensityCutoff) return true;
    if (length(ray.direction) < 0.99 || !Number.isFinite(ray.direction.x + ray.direction.y))
      return false;
    const hit = findNearestHit(scene, ray.origin, ray.direction);
    if (!hit) return false;

    let termination: TerminationReason = 'continued';
    let nextRay: Ray | null = null;
    if (step >= OPTICS.maxDepth) {
      termination = 'depth-limit';
    } else if (hit.hitType === 'boundary') {
      termination = 'out-of-bounds';
    } else if (hit.hitType === 'wall' || hit.hitType === 'absorber') {
      termination = 'absorbed';
    } else if (hit.hitType === 'receiver') {
      addReceiverContribution(receiverValues, hit.objectId, ray.band, ray.intensity);
      termination = 'received';
    } else if (hit.hitType === 'mirror') {
      const mirror = hit.object as Mirror;
      nextRay = continuedRay(ray, hit.point, reflect(ray.direction, hit.normal), {
        intensity: ray.intensity * (mirror.reflectivity ?? OPTICS.defaultMirrorReflectivity),
      });
    } else if (hit.hitType === 'lens') {
      const lens = hit.object as Lens;
      nextRay = continuedRay(
        ray,
        hit.point,
        applyThinLens(
          ray.direction,
          { x: hit.point.x - lens.x, y: hit.point.y - lens.y },
          lens.rotation,
          lens.focalLength,
        ),
        {
          intensity: ray.intensity * (lens.transmission ?? OPTICS.defaultLensTransmission),
        },
      );
    } else if (hit.hitType === 'prism') {
      const prism = hit.object as Prism;
      const exiting = ray.mediumObjectId === prism.id;
      const nextIndex = exiting ? OPTICS.airIndex : OPTICS.prismIndices[ray.band];
      const result = refract(ray.direction, hit.normal, ray.mediumIndex, nextIndex);
      const changes: Partial<Ray> = result.totalInternalReflection
        ? { intensity: ray.intensity * OPTICS.prismSurfaceTransmission }
        : {
            intensity: ray.intensity * OPTICS.prismSurfaceTransmission,
            mediumIndex: nextIndex,
            mediumObjectId: exiting ? undefined : prism.id,
          };
      nextRay = continuedRay(ray, hit.point, result.direction, changes);
    }

    const key = quantizedRayKey(ray, hit.objectId);
    if (visited.has(key) && nextRay) {
      termination = 'loop-detected';
      nextRay = null;
    }
    visited.add(key);
    segments.push({
      rayId: ray.id,
      start: ray.origin,
      end: hit.point,
      hitType: hit.hitType,
      hitObjectId: hit.objectId,
      band: ray.band,
      intensity: ray.intensity,
      termination,
    });
    if (!nextRay) return true;
    ray = nextRay;
  }
  return true;
}

export function traceScene(scene: OpticalScene): TraceResult {
  const segments: RaySegment[] = [];
  const receiverValues: ReceiverAccumulator = new Map();
  const rays = scene.emitters.flatMap(emitterRays);
  let safelyTerminated = true;
  for (const ray of rays) {
    safelyTerminated = traceSingleRay(ray, scene, segments, receiverValues) && safelyTerminated;
  }
  const receivers = scene.objects
    .filter((object): object is Receiver => object.type === 'receiver')
    .map((receiver) => evaluateReceiver(receiver, receiverValues));
  return { segments, receivers, tracedRayCount: rays.length, safelyTerminated };
}

export function allReceiversSatisfied(result: TraceResult): boolean {
  return result.receivers.length > 0 && result.receivers.every((receiver) => receiver.satisfied);
}
