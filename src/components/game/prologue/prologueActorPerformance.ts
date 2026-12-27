import { getPrologueFinalKnockPulse } from '@/engine/cinematic/prologueFinalKnockSequence';

export type WorkstationActorPose = {
  head: [number, number, number];
  torso: [number, number, number] | null;
};

const BASE_HEAD_PITCH = 0.035;

function smoothstep(value: number, start: number, end: number): number {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

/**
 * Directed upper-body acting for the prologue's seated hero.
 * The authored sitting clip remains the motion foundation; this only layers
 * restrained head and torso cues at deliberate editorial beats.
 */
export function getWorkstationActorPose(
  event: string,
  elapsedSeconds: number,
  reducedMotion: boolean,
): WorkstationActorPose {
  const elapsed = Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0);
  if (reducedMotion) {
    return { head: [BASE_HEAD_PITCH, 0, 0], torso: null };
  }

  const breath = Math.sin((elapsed / 3.5) * Math.PI * 2);
  let response = 0;

  if (event === 'monitor_wake') {
    response = smoothstep(elapsed, 0.35, 1.05) * (1 - smoothstep(elapsed, 2.4, 3.2));
    return {
      // His attention is pulled down and to the monitor before he moves.
      head: [
        BASE_HEAD_PITCH + breath * 0.004 + response * 0.12,
        -response * 0.12,
        breath * 0.003 - response * 0.018,
      ],
      torso: response > 0.001 ? [-response * 0.035, -response * 0.045, response * 0.008] : null,
    };
  }

  if (event === 'identity_packet' || event === 'future_date') {
    response = smoothstep(elapsed, 0.3, 0.9) * (1 - smoothstep(elapsed, 2, 2.8));
    const intensity = event === 'future_date' ? 1.35 : 1;
    return {
      // The impossible signature moves from curiosity to a quiet recoil.
      head: [
        BASE_HEAD_PITCH + breath * 0.003 - response * 0.055 * intensity,
        response * 0.105 * intensity,
        response * 0.012 * intensity,
      ],
      torso: response > 0.001
        ? [
            response * 0.035 * intensity,
            response * 0.048 * intensity,
            -response * 0.014 * intensity,
          ]
        : null,
    };
  }

  if (event === 'final_knock') {
    response = getPrologueFinalKnockPulse(elapsed * 1000);
    return {
      // The same authored knock envelope drives the actor, camera and sound.
      head: [
        BASE_HEAD_PITCH + response * 0.38,
        -response * 0.34,
        response * 0.045,
      ],
      torso: response > 0.001
        ? [
            response * 0.28,
            response * 0.24,
            -response * 0.11,
          ]
        : null,
    };
  }

  if (event === 'final_aftershock') {
    response = smoothstep(elapsed, 0.2, 0.8) * (1 - smoothstep(elapsed, 2.2, 3.1));
    return {
      // After the strike he settles, but does not return to a relaxed pose.
      head: [
        BASE_HEAD_PITCH + breath * 0.002 + response * 0.045,
        -response * 0.065,
        response * 0.008,
      ],
      torso: response > 0.001
        ? [response * 0.025, response * 0.032, -response * 0.009]
        : null,
    };
  }

  // The hero_still insert deliberately suppresses even idle breathing.
  if (event === 'hero_still') {
    return { head: [BASE_HEAD_PITCH, 0, 0], torso: null };
  }

  return {
    head: [BASE_HEAD_PITCH + breath * 0.004, 0, breath * 0.003],
    torso: null,
  };
}

/**
 * Directed acting for the impossible duplicate. It begins with a slight,
 * downward head angle, freezes during the two-figure hold, then tracks the
 * camera and reacts to the same knock envelope as sound and the seated hero.
 */
export function getImpossibleDoublePose(
  event: string,
  elapsedSeconds: number,
  reducedMotion: boolean,
): WorkstationActorPose {
  const elapsed = Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0);
  if (reducedMotion) return { head: [BASE_HEAD_PITCH, 0, 0], torso: null };

  const breath = Math.sin(elapsed * 1.25) * 0.0025;
  const stillHead: [number, number, number] = [0.082, -0.105, -0.052];

  if (event === 'dream_figure') {
    const reveal = smoothstep(elapsed, 0.15, 1.25);
    return {
      head: [
        BASE_HEAD_PITCH + reveal * 0.075 + breath,
        -reveal * 0.055,
        -reveal * 0.045,
      ],
      torso: reveal > 0.02
        ? [-reveal * 0.024, -reveal * 0.014, reveal * 0.008]
        : null,
    };
  }

  if (event === 'double_reveal') {
    const settle = smoothstep(elapsed, 0.08, 0.8);
    return {
      head: [
        0.078 + breath,
        -0.065 - settle * 0.04,
        -0.046,
      ],
      torso: [-0.022 * settle, -0.018 * settle, 0.006 * settle],
    };
  }

  if (event === 'camera_motion') {
    const follow = smoothstep(elapsed, 0.2, 1.5);
    return {
      head: [
        stillHead[0] + follow * 0.018 + breath,
        stillHead[1] - follow * 0.085,
        stillHead[2] - follow * 0.012,
      ],
      torso: follow > 0.02
        ? [-follow * 0.012, -follow * 0.018, follow * 0.004]
        : null,
    };
  }

  if (event === 'final_knock') {
    const pulse = getPrologueFinalKnockPulse(elapsed * 1000);
    return {
      head: [
        stillHead[0] + pulse * 0.18,
        stillHead[1] - pulse * 0.035,
        stillHead[2] + pulse * 0.035,
      ],
      torso: pulse > 0.001
        ? [pulse * 0.11, pulse * 0.035, -pulse * 0.045]
        : null,
    };
  }

  if (
    event === 'double_hold'
    || event === 'hero_still'
    || event === 'warning'
    || event === 'final_aftershock'
  ) {
    return { head: stillHead, torso: null };
  }

  return {
    head: [stillHead[0] + breath, stillHead[1], stillHead[2]],
    torso: null,
  };
}
