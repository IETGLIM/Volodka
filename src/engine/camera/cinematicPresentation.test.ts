import { afterEach, describe, expect, it } from 'vitest';
import {
  getCinematicPresentationMode,
  isFirstPersonMode,
  resetCinematicPresentation,
  shouldShowThirdPersonAvatar,
  shouldUseFirstPersonExploration,
  shouldUseFirstPersonHands,
  toggleExplorationPerspective,
} from './cinematicPresentation';
import { resetInteractionSession } from '@/engine/interaction/interactionSession';

describe('exploration camera perspective', () => {
  afterEach(() => {
    resetCinematicPresentation();
    resetInteractionSession();
  });

  it('defaults to third person and toggles both directions', () => {
    expect(getCinematicPresentationMode()).toBe('third_person');
    expect(isFirstPersonMode()).toBe(false);

    expect(toggleExplorationPerspective()).toBe('first_person');
    expect(isFirstPersonMode()).toBe(true);

    expect(toggleExplorationPerspective()).toBe('third_person');
    expect(isFirstPersonMode()).toBe(false);
  });

  it('enables first-person camera and hands only during free exploration', () => {
    toggleExplorationPerspective();
    expect(shouldUseFirstPersonExploration('exploration', null)).toBe(true);
    expect(shouldUseFirstPersonHands('exploration', null)).toBe(true);
    expect(shouldUseFirstPersonExploration('cutscene', null)).toBe(false);
    expect(shouldUseFirstPersonExploration('exploration', 'intro_wakeup')).toBe(false);
    expect(shouldShowThirdPersonAvatar('cutscene', 'story_cutscene')).toBe(true);
  });

  it('keeps combat hand presentation available independent of exploration mode', () => {
    expect(shouldUseFirstPersonHands('combat', null)).toBe(true);
  });
});
