import { describe, expect, it } from 'vitest';
import {
  getImpossibleDoublePose,
  getWorkstationActorPose,
} from './prologueActorPerformance';

describe('getWorkstationActorPose', () => {
  it('lets the monitor wake pull the hero toward the workstation, then settles', () => {
    const start = getWorkstationActorPose('monitor_wake', 0, false);
    const peak = getWorkstationActorPose('monitor_wake', 1.5, false);
    const settled = getWorkstationActorPose('monitor_wake', 3.5, false);

    expect(start.torso).toBeNull();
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
    const firstHit = getWorkstationActorPose('final_knock', 0.5, false);
    const betweenHits = getWorkstationActorPose('final_knock', 0.8, false);
    const finalHit = getWorkstationActorPose('final_knock', 1.05, false);

    expect(before.torso).toBeNull();
    expect(firstHit.torso?.[0]).toBeGreaterThan(0);
    expect(finalHit.torso?.[0]).toBeGreaterThan(betweenHits.torso?.[0] ?? 0);
  });

  it('holds a genuinely still pose on the hero_still insert', () => {
    const pose = getWorkstationActorPose('hero_still', 2, false);
    expect(pose).toEqual({ head: [0.035, 0, 0], torso: null });
  });

  it('directs the duplicate from its first downward tilt into a controlled still hold', () => {
    const reveal = getImpossibleDoublePose('dream_figure', 1.1, false);
    const holdEarly = getImpossibleDoublePose('double_hold', 0.1, false);
    const holdLate = getImpossibleDoublePose('double_hold', 4.5, false);

    expect(reveal.head[0]).toBeGreaterThan(0.08);
    expect(reveal.head[1]).toBeLessThan(0);
    expect(reveal.torso?.[0]).toBeLessThan(0);
    expect(holdEarly).toEqual(holdLate);
    expect(holdEarly.torso).toBeNull();
  });

  it('lets the duplicate follow the camera and react to the same three-knock envelope', () => {
    const beforeFollow = getImpossibleDoublePose('camera_motion', 0.1, false);
    const afterFollow = getImpossibleDoublePose('camera_motion', 1.6, false);
    const beforeKnock = getImpossibleDoublePose('final_knock', 0.2, false);
    const firstHit = getImpossibleDoublePose('final_knock', 0.5, false);
    const finalHit = getImpossibleDoublePose('final_knock', 1.05, false);

    expect(afterFollow.head[1]).toBeLessThan(beforeFollow.head[1]);
    expect(beforeKnock.torso).toBeNull();
    expect(firstHit.torso?.[0]).toBeGreaterThan(0);
    expect(finalHit.torso?.[0]).toBeGreaterThan(firstHit.torso?.[0] ?? 0);
  });

  it('keeps the duplicate neutral under reduced motion', () => {
    const pose = getImpossibleDoublePose('final_knock', 1.05, true);
    expect(pose).toEqual({ head: [0.035, 0, 0], torso: null });
  });

  it('honours reduced motion and never layers a procedural torso pose', () => {
    const pose = getWorkstationActorPose('future_date', 1.3, true);
    expect(pose).toEqual({ head: [0.035, 0, 0], torso: null });
  });
});
