import { describe, expect, it } from 'vitest';
import { getWorkstationActorPose } from './prologueActorPerformance';

describe('getWorkstationActorPose', () => {
  it('lets the monitor wake pull the hero toward the workstation, then settles', () => {
    const start = getWorkstationActorPose('monitor_wake', 0, false);
    const peak = getWorkstationActorPose('monitor_wake', 1.5, false);
    const settled = getWorkstationActorPose('monitor_wake', 3.5, false);

    expect(start.torso).toEqual([0, 0, 0]);
    expect(peak.head[1]).toBeLessThan(0);
    expect(peak.torso?.[0]).toBeLessThan(0);
    expect(Math.abs(settled.torso?.[0] ?? 0)).toBeLessThan(0.001);
  });

  it('makes the impossible date provoke a stronger recoil than the first packet', () => {
    const first = getWorkstationActorPose('identity_packet', 1.3, false);
    const future = getWorkstationActorPose('future_date', 1.3, false);

    expect(future.torso?.[0]).toBeGreaterThan(first.torso?.[0] ?? 0);
    expect(future.head[1]).toBeGreaterThan(first.head[1]);
  });

  it('uses the three-knock sound envelope for the actor recoil', () => {
    const before = getWorkstationActorPose('final_knock', 0.25, false);
    const firstHit = getWorkstationActorPose('final_knock', 0.75, false);
    const betweenHits = getWorkstationActorPose('final_knock', 1.4, false);
    const secondHit = getWorkstationActorPose('final_knock', 1.55, false);

    expect(before.torso?.[0]).toBe(0);
    expect(firstHit.torso?.[0]).toBeGreaterThan(0);
    expect(secondHit.torso?.[0]).toBeGreaterThan(betweenHits.torso?.[0] ?? 0);
  });

  it('holds a genuinely still pose on the hero_still insert', () => {
    const pose = getWorkstationActorPose('hero_still', 2, false);
    expect(pose).toEqual({ head: [0.035, 0, 0], torso: null });
  });

  it('honours reduced motion and never layers a procedural torso pose', () => {
    const pose = getWorkstationActorPose('future_date', 1.3, true);
    expect(pose).toEqual({ head: [0.035, 0, 0], torso: null });
  });
});
