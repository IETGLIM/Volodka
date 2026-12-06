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
import { resetInteractionSession, writeInteractionSession } from '@/engine/interaction/interactionSession';
import { InteractionState } from '@/engine/interaction/interactionMachine';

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

  it('shows combat hands only when first-person perspective is selected', () => {
    expect(shouldUseFirstPersonHands('combat', null)).toBe(false);
    expect(shouldShowThirdPersonAvatar('combat', null)).toBe(true);

    toggleExplorationPerspective();
    expect(shouldUseFirstPersonHands('combat', null)).toBe(true);
    expect(shouldShowThirdPersonAvatar('combat', null)).toBe(false);

    toggleExplorationPerspective();
    expect(shouldUseFirstPersonHands('combat', null)).toBe(false);
    expect(shouldShowThirdPersonAvatar('combat', null)).toBe(true);
  });

  it('hides the first-person viewmodel during locked dialogue', () => {
    toggleExplorationPerspective();
    writeInteractionSession(InteractionState.Dialogue, 'office_alexander', { force: true });
    expect(shouldUseFirstPersonHands('exploration', null)).toBe(false);
  });
});
