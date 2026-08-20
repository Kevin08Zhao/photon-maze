import { describe, expect, it } from 'vitest';
import {
  add,
  allReceiversSatisfied,
  applyThinLens,
  fromAngle,
  length,
  nearestIntersection,
  normalize,
  rayCircleIntersection,
  raySegmentIntersection,
  reflect,
  refract,
  traceScene,
  type Intersection,
  type OpticalScene,
} from './index';

describe('vector geometry', () => {
  it('normalizes and adds vectors', () => {
    expect(length(normalize({ x: 3, y: 4 }))).toBeCloseTo(1, 8);
    expect(add({ x: 2, y: 3 }, { x: -1, y: 4 })).toEqual({ x: 1, y: 7 });
  });

  it('intersects finite segments and circles', () => {
    const segment = raySegmentIntersection(
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 5, y: -2 },
      { x: 5, y: 2 },
    );
    expect(segment?.point.x).toBeCloseTo(5);
    expect(
      raySegmentIntersection({ x: 0, y: 3 }, { x: 1, y: 0 }, { x: 5, y: -2 }, { x: 5, y: 2 }),
    ).toBeNull();
    expect(rayCircleIntersection({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 8, y: 0 }, 2)?.distance).toBe(
      6,
    );
  });

  it('orders nearly equal hits deterministically', () => {
    const base = {
      point: { x: 1, y: 1 },
      distance: 2,
      normal: { x: -1, y: 0 },
      object: null,
    } as const;
    const hits: Intersection[] = [
      { ...base, hitType: 'boundary', objectId: 'z' },
      { ...base, hitType: 'receiver', objectId: 'target' },
    ];
    expect(nearestIntersection(hits)?.objectId).toBe('target');
  });
});

describe('optical transforms', () => {
  it('reflects at several angles', () => {
    expect(reflect({ x: 1, y: 0 }, { x: -1, y: 0 })).toEqual({ x: -1, y: 0 });
    const diagonal = reflect(normalize({ x: 1, y: 1 }), { x: 0, y: -1 });
    expect(diagonal.x).toBeCloseTo(Math.SQRT1_2);
    expect(diagonal.y).toBeCloseTo(-Math.SQRT1_2);
  });

  it('applies Snell refraction in both directions and detects TIR', () => {
    const normalEntry = refract({ x: 1, y: 0 }, { x: -1, y: 0 }, 1, 1.5);
    expect(normalEntry.direction).toEqual({ x: 1, y: 0 });
    const angledEntry = refract(normalize({ x: 1, y: 0.6 }), { x: -1, y: 0 }, 1, 1.5);
    expect(Math.abs(angledEntry.direction.y)).toBeLessThan(Math.abs(normalize({ x: 1, y: 0.6 }).y));
    const totalReturn = refract(normalize({ x: 0.45, y: 0.89 }), { x: -1, y: 0 }, 1.52, 1);
    expect(totalReturn.totalInternalReflection).toBe(true);
  });

  it('focuses, diverges, rotates, and supports reverse travel', () => {
    const center = applyThinLens({ x: 1, y: 0 }, { x: 0, y: 0 }, 0, 100);
    expect(center).toEqual({ x: 1, y: 0 });
    expect(applyThinLens({ x: 1, y: 0 }, { x: 0, y: 20 }, 0, 100).y).toBeLessThan(0);
    expect(applyThinLens({ x: 1, y: 0 }, { x: 0, y: 20 }, 0, -100).y).toBeGreaterThan(0);
    const rotated = applyThinLens(fromAngle(Math.PI / 2), { x: 20, y: 0 }, Math.PI / 2, 100);
    expect(rotated.x).toBeLessThan(0);
    const reverse = applyThinLens({ x: -1, y: 0 }, { x: 0, y: 20 }, 0, 100);
    expect(reverse.x).toBeLessThan(0);
  });
});

describe('tracer', () => {
  const scene: OpticalScene = {
    board: { width: 600, height: 360 },
    emitters: [
      {
        id: 'emitter',
        type: 'emitter',
        x: 80,
        y: 180,
        rotation: 0,
        spectrum: ['red'],
        intensity: 1,
      },
    ],
    objects: [
      {
        id: 'receiver',
        type: 'receiver',
        x: 500,
        y: 180,
        radius: 22,
        requirement: { red: 0.8, minTotal: 0.8 },
      },
    ],
  };

  it('activates a receiver only for a real ray', () => {
    const result = traceScene(scene);
    expect(result.receivers[0]?.red).toBeCloseTo(1);
    expect(allReceiversSatisfied(result)).toBe(true);
    const blocked = traceScene({
      ...scene,
      objects: [
        { id: 'wall', type: 'wall', x: 300, y: 180, width: 20, height: 100 },
        ...scene.objects,
      ],
    });
    expect(allReceiversSatisfied(blocked)).toBe(false);
  });

  it('attenuates reflected intensity and terminates safely', () => {
    const reflected = traceScene({
      board: { width: 400, height: 400 },
      emitters: [
        { id: 'e', type: 'emitter', x: 60, y: 200, rotation: 0, spectrum: ['blue'], intensity: 1 },
      ],
      objects: [
        { id: 'm', type: 'mirror', x: 200, y: 200, rotation: Math.PI / 4, length: 180 },
        {
          id: 'r',
          type: 'receiver',
          x: 200,
          y: 330,
          radius: 20,
          requirement: { blue: 0.9, minTotal: 0.9 },
        },
      ],
    });
    expect(reflected.safelyTerminated).toBe(true);
    expect(reflected.receivers[0]?.blue).toBeCloseTo(0.98);
  });
});
