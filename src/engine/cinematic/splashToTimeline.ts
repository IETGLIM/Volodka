/**
 * Convert interaction splash presets into unified timeline phases.
 * Each camera segment between waypoints becomes one phase (camera-only).
 */

import type { InteractionSplashPreset } from '@/data/interactionSplashes';
import type { ResolvedInteractionSplash } from '@/engine/interaction/resolveInteractionSplash';
import type { CinematicTimelineDef } from './cinematicTimelineTypes';
import { waypointsToTimelinePhases } from './cinematicWaypointPhases';
import type { CinematicActorMotion } from './cinematicTimelineTypes';

/**
 * Prop splashes are staged as a small physical beat, not a camera-only zoom.
 * The cinematic avatar enters the prop's interaction space during the first
 * camera segment, then settles into an idle pose while the close-up holds.
 * Root translation stays in the timeline keyframes so the animation clip
 * itself remains in-place and does not double-apply locomotion.
 */
function actorMotionForPropBeat(
  preset: InteractionSplashPreset,
  phaseIndex: number,
): CinematicActorMotion {
  if (phaseIndex === 0) {
    return {
      mode: 'in_place',
      clip: 'walking',
      keyframes: [
        { t: 0, position: [0, 0, 1.45], facingY: Math.PI },
        { t: 1, position: [0, 0, 0.95], facingY: Math.PI },
      ],
    };
  }

  // Match the held pose to the action implied by the prop preset. These are
  // existing hero clips; no new animation assets or parallel controller.
  const clip =
    preset.kind === 'read_focus'
      ? 'sitting'
      : preset.kind === 'prop_push_in' || preset.kind === 'desk_work'
        ? 'working'
        : 'idle';

  return {
    mode: 'in_place',
    clip,
    keyframes: [
      { t: 0, position: [0, 0, 0.95], facingY: Math.PI },
      { t: 1, position: [0, 0, 0.95], facingY: Math.PI },
    ],
  };
}

function stagePropActor(
  phases: ReturnType<typeof waypointsToTimelinePhases>,
  preset: InteractionSplashPreset,
): ReturnType<typeof waypointsToTimelinePhases> {
  // NPC introductions frame the NPC, not a second player avatar. Only prop
  // interactions should stage the hero into the cinematic camera space.
  if (preset.kind === 'npc_orbit') return phases;

  return phases.map((phase, index) => ({
    ...phase,
    actor: actorMotionForPropBeat(preset, index),
  }));
}

function overlayFromPreset(preset: InteractionSplashPreset) {
  if (!preset.textOverlay && preset.letterboxStyle === 'none') return undefined;
  return {
    text: preset.textOverlay ?? '',
    subtitle: preset.subtitle,
    accentColor: preset.textAccentColor ?? '#9db3c8',
    letterboxStyle: preset.letterboxStyle ?? 'thin',
  };
}

export function splashPresetToTimeline(preset: InteractionSplashPreset): CinematicTimelineDef {
  return {
    id: `splash_${preset.id}`,
    phases: stagePropActor(
      waypointsToTimelinePhases(preset.waypoints, overlayFromPreset(preset), {
        phaseIdPrefix: 'splash',
      }),
      preset,
    ),
    fallbackMs: preset.durationMs + 500,
  };
}

export function resolvedSplashToTimeline(splash: ResolvedInteractionSplash): CinematicTimelineDef {
  const def = splashPresetToTimeline(splash.preset);
  return {
    ...def,
    anchor: { position: splash.anchorPosition },
    fallbackMs: splash.durationMs + 500,
  };
}
