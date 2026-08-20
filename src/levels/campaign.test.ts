import { describe, expect, it } from 'vitest';
import { allReceiversSatisfied, traceScene } from '../optics';
import { CAMPAIGN } from './campaign';
import { sceneForLevel, validateLevel } from './schema';

describe('campaign data', () => {
  it('contains 12 schema-valid levels across three chapters', () => {
    expect(CAMPAIGN).toHaveLength(12);
    expect(new Set(CAMPAIGN.map((level) => level.chapter))).toEqual(new Set([1, 2, 3]));
    for (const level of CAMPAIGN) expect(validateLevel(level)).toEqual([]);
  });

  for (const level of CAMPAIGN) {
    it(`${level.id} authored solution is physically valid`, () => {
      const result = traceScene(sceneForLevel(level, level.solution));
      expect(result.safelyTerminated).toBe(true);
      expect(result.receivers.map((reading) => [reading.receiverId, reading.satisfied])).toEqual(
        result.receivers.map((reading) => [reading.receiverId, true]),
      );
      expect(allReceiversSatisfied(result)).toBe(true);
      expect(allReceiversSatisfied(traceScene(sceneForLevel(level)))).toBe(false);
    });
  }
});
