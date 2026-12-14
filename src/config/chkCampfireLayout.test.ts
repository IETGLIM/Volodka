import { describe, expect, it } from 'vitest';
import { TRIGGER_ZONES } from '@/data/triggerZones';
import { CHK_CAMPFIRE_HEARTH } from './chkCampfireLayout';

describe('ChK campfire ash-circle interaction placement', () => {
  it('anchors the examine zone to the authored central fire ring', () => {
    const zone = TRIGGER_ZONES.find((candidate) => candidate.id === 'campfire_ash_circle');

    expect(zone).toBeDefined();
    expect(zone?.sceneId).toBe('chk_campfire_night');
    expect(zone?.position).toEqual(CHK_CAMPFIRE_HEARTH.ashInteractionPosition);
    expect(zone?.size).toEqual(CHK_CAMPFIRE_HEARTH.ashInteractionSize);
    expect(CHK_CAMPFIRE_HEARTH.ashInteractionSize[0]).toBeGreaterThanOrEqual(
      CHK_CAMPFIRE_HEARTH.ashRingRadius * 2,
    );
    expect(CHK_CAMPFIRE_HEARTH.ashInteractionSize[2]).toBeGreaterThanOrEqual(
      CHK_CAMPFIRE_HEARTH.ashRingRadius * 2,
    );
  });

  it('keeps the ash-circle prompt reachable while standing beside the fire', () => {
    const [x, y, z] = CHK_CAMPFIRE_HEARTH.ashInteractionPosition;
    const [width, , depth] = CHK_CAMPFIRE_HEARTH.ashInteractionSize;
    const standingPlayer = [x, 0, z] as const;
    const distance = Math.hypot(standingPlayer[0] - x, standingPlayer[1] - y, standingPlayer[2] - z);
    const proximityRange = Math.max(width, depth) / 2 + 1;

    expect(distance).toBeLessThan(proximityRange);
  });
});
