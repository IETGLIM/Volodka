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
