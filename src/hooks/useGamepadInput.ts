/* ─── Volodka RPG – gamepad input loop ─── */

import { useEffect, useRef, type Dispatch, type MutableRefObject } from 'react';
import { getInteractionState } from '@/components/3d/InteractionSystemBridge';
import { isInteractionLocked } from '@/engine/interaction/interactionSession';
import { InteractionState } from '@/engine/interaction/interactionMachine';
import {
  GAMEPAD,
  pollGamepad,
  consumeButtonPress,
  stickToVirtualMovement,
  supportsGamepadCameraZoom,
} from '@/engine/input/gamepad';
import { setPendingGamepadOrbit } from '@/engine/input/gamepadCamera';
import { toggleExplorationPerspective } from '@/engine/camera/cinematicPresentation';
import { fireInteractPress } from '@/engine/input/fireInteractPress';
import { isNarrativeMovementLocked } from '@/shared/exploreHubNodes';
import { isEncounterPresentationActive } from '@/engine/combat/encounterPresentation';
import { isGameplayOverlayLocomotionLocked } from '@/engine/player/playerLocomotionGate';
import type { GamePhase } from '@/shared/gamePhase';
import type { VirtualControls } from '@/hooks/useGamePhysics';
import {
  areSharedVirtualControlsWritable,
  clearSharedVirtualControls,
} from '@/engine/VirtualControlsState';
import type { PanelType } from '@/components/game/orchestrator/types';
import { getLiveGamePhase, getUIStoreState } from '@/store/stores/uiStore';
import { isCinematicTimelineActive } from '@/engine/cinematic/cinematicTimelineOrchestrator';

export interface UseGamepadInputOptions {
  virtualControlsRef: MutableRefObject<VirtualControls>;
  panelStackLength: number;
  dispatchPanel: Dispatch<PanelType>;
  closePanel: () => void;
  skipActiveCutscene: () => boolean;
}

function dispatchKey(code: string, key: string): void {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true }),
  );
}

/** uiSlice.mode is always `'exploration'` — phase must come from live slice flags. */
function readGamepadPhase(): GamePhase {
  return getLiveGamePhase();
}

function shouldBlockMovement(mode: GamePhase, panelStackLength: number): boolean {
  const { showStoryOverlay, currentNodeId } = getUIStoreState();
  if (mode !== 'exploration' && mode !== 'combat') return true;
  if (isEncounterPresentationActive()) return true;
  if (isNarrativeMovementLocked(showStoryOverlay, currentNodeId)) return true;
  if (getInteractionState() === InteractionState.Dialogue) return true;
  if (panelStackLength > 0) return true;
  if (isGameplayOverlayLocomotionLocked()) return true;
  return false;
}

function shouldBlockOrbit(mode: GamePhase): boolean {
  const { showStoryOverlay, currentNodeId } = getUIStoreState();
  // Session 12-B: block during 'intro' phase AND any active cinematic
  // timeline. The timeline owns the camera during these windows, so any
  // gamepad right-stick orbit input would silently mutate the yaw/pitch
  // refs (which then carry into the post-cinematic exploration pose).
  // `isCinematicTimelineActive()` is the robust gate — catches any active
  // timeline regardless of phase. The explicit `mode === 'intro'` check
  // covers the brief window where the timeline hasn't started yet but the
  // intro phase is already set.
  if (
    isNarrativeMovementLocked(showStoryOverlay, currentNodeId)
    || mode === 'cutscene'
    || mode === 'intro'
    || isCinematicTimelineActive()
  ) return true;
  return getInteractionState() === InteractionState.Dialogue;
}

function shouldBlockZoom(mode: GamePhase): boolean {
  const { showStoryOverlay, currentNodeId } = getUIStoreState();
  // Keep gamepad zoom consistent with mouse wheel and touch pinch:
  // both exploration and combat allow camera zoom in either perspective.
  // Intro, dialogue and active cinematic timelines retain camera ownership.
  if (
    !supportsGamepadCameraZoom(mode)
    || isNarrativeMovementLocked(showStoryOverlay, currentNodeId)
    || isCinematicTimelineActive()
  ) return true;
  return getInteractionState() === InteractionState.Dialogue;
}

/** Poll Gamepad API each frame → virtual controls, camera orbit, and menu shortcuts. */
export function useGamepadInput({
  virtualControlsRef,
  panelStackLength,
  dispatchPanel,
  closePanel,
  skipActiveCutscene,
}: UseGamepadInputOptions): void {
  const panelStackLengthRef = useRef(panelStackLength);
  const skipCutsceneRef = useRef(skipActiveCutscene);
  const dispatchPanelRef = useRef(dispatchPanel);
  const closePanelRef = useRef(closePanel);
  const previousButtonsRef = useRef<Map<number, boolean[]>>(new Map());
  const wasConnectedRef = useRef(false);

  useEffect(() => {
    panelStackLengthRef.current = panelStackLength;
    skipCutsceneRef.current = skipActiveCutscene;
    dispatchPanelRef.current = dispatchPanel;
    closePanelRef.current = closePanel;
  });

  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const frame = pollGamepad();
      const mode = readGamepadPhase();
      const panelCount = panelStackLengthRef.current;
      const blockMove = shouldBlockMovement(mode, panelCount);
      const blockOrbit = shouldBlockOrbit(mode);
      const blockZoom = shouldBlockZoom(mode);

      if (frame.connected) {
        if (!blockMove && areSharedVirtualControlsWritable()) {
          const move = stickToVirtualMovement(frame.leftStick);
          const vc = virtualControlsRef.current;
          vc.forward = move.forward;
          vc.backward = move.backward;
          vc.left = move.left;
          vc.right = move.right;
          vc.moveMagnitude = move.moveMagnitude;
          vc.run = frame.buttons[GAMEPAD.LB] ? 1 : 0;
          vc.jump = frame.buttons[GAMEPAD.B] ? 1 : 0;
        } else if (wasConnectedRef.current) {
          // Single clear API — same zeros as overlay-lock path (no parallel clear).
          clearSharedVirtualControls();
        }

        if (!blockOrbit && !blockZoom) {
          setPendingGamepadOrbit(frame);
        } else if (!blockOrbit) {
          setPendingGamepadOrbit({ ...frame, lt: 0, rt: 0 });
        } else {
          setPendingGamepadOrbit(null);
        }

        const padIdx = frame.index;

        if (consumeButtonPress(padIdx, GAMEPAD.A, frame.buttons[GAMEPAD.A] ?? false, previousButtonsRef)) {
          fireInteractPress('gamepad');
        }

        if (consumeButtonPress(padIdx, GAMEPAD.B, frame.buttons[GAMEPAD.B] ?? false, previousButtonsRef)) {
          // Reuse the actual modal cancel action so focus restoration, sound
          // and animation all follow the same UI path as a pointer press.
          const cancelAction = document.querySelector<HTMLButtonElement>('[data-gamepad-cancel]');
          if (cancelAction?.isConnected && !cancelAction.disabled) cancelAction.click();
        }

        if (consumeButtonPress(padIdx, GAMEPAD.START, frame.buttons[GAMEPAD.START] ?? false, previousButtonsRef)) {
          if (skipCutsceneRef.current()) {
            /* cutscene handled */
          } else if (panelCount > 0) {
            closePanelRef.current();
          } else if (mode === 'exploration') {
            dispatchPanelRef.current('menu');
          } else if (mode === 'menu') {
            /* menu navigation handled by useMenuNavigation */
          } else {
            dispatchKey('Escape', 'Escape');
          }
        }

        // Right-stick click (R3) mirrors the Z-key shortcut and on-screen perspective button.
        const perspectivePressed = consumeButtonPress(
          padIdx,
          GAMEPAD.RS,
          frame.buttons[GAMEPAD.RS] ?? false,
          previousButtonsRef,
        );
        if (perspectivePressed && (mode === 'exploration' || mode === 'combat') && panelCount === 0 && !blockOrbit && !isInteractionLocked()) {
          toggleExplorationPerspective();
        }

        if (consumeButtonPress(padIdx, GAMEPAD.Y, frame.buttons[GAMEPAD.Y] ?? false, previousButtonsRef)) {
          dispatchPanelRef.current('inventory');
        }

        if (consumeButtonPress(padIdx, GAMEPAD.X, frame.buttons[GAMEPAD.X] ?? false, previousButtonsRef)) {
          dispatchPanelRef.current('quests');
        }

        if (consumeButtonPress(padIdx, GAMEPAD.SELECT, frame.buttons[GAMEPAD.SELECT] ?? false, previousButtonsRef)) {
          dispatchPanelRef.current('journal');
        }

        wasConnectedRef.current = true;
      } else {
        if (wasConnectedRef.current) {
          clearSharedVirtualControls();
          previousButtonsRef.current.clear();
          wasConnectedRef.current = false;
        }
        setPendingGamepadOrbit(null);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      setPendingGamepadOrbit(null);
    };
  }, [virtualControlsRef]);
}
