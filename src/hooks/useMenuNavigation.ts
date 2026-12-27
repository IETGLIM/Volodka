import { useEffect, useRef, useCallback } from 'react';
import { pollGamepad, consumeButtonPress, GAMEPAD } from '@/engine/input/gamepad';
import { audioEngine } from '@/engine/AudioEngine';

export interface MenuNavigationItem {
  id: string;
  disabled?: boolean;
}

export interface UseMenuNavigationOptions {
  items: MenuNavigationItem[];
  selectedIndex: number;
  setSelectedIndex: (index: number) => void;
  onSelect: (id: string) => void;
  /** When false, keyboard/gamepad handlers are inactive. */
  enabled: boolean;
  /** Optional B / cancel action for nested menus and modal choices. */
  onGamepadBack?: () => void;
  /** Disable A/confirm edge handling when a parent owns a more specific modal input loop. */
  gamepadSelectEnabled?: boolean;
}

const STICK_DEADZONE = 0.45;
const REPEAT_MS = 180;

/** One keyboard/controller contract for all menu lists and modal choices. */
export function useMenuNavigation({
  items,
  selectedIndex,
  setSelectedIndex,
  onSelect,
  enabled,
  onGamepadBack,
  gamepadSelectEnabled = true,
}: UseMenuNavigationOptions): void {
  const enabledIndices = items.map((item, index) => (!item.disabled ? index : -1)).filter((index) => index >= 0);

  const moveSelection = useCallback(
    (direction: 1 | -1) => {
      if (enabledIndices.length === 0) return;
      const currentIndex = enabledIndices.indexOf(selectedIndex);
      const base = currentIndex >= 0 ? currentIndex : 0;
      const next = direction === 1
        ? (base < enabledIndices.length - 1 ? base + 1 : 0)
        : (base > 0 ? base - 1 : enabledIndices.length - 1);
      setSelectedIndex(enabledIndices[next]!);
      audioEngine.playSfx('click');
    },
    [enabledIndices, selectedIndex, setSelectedIndex],
  );

  // The keyboard listener follows React state; the controller loop reads this
  // ref so focus changes do not tear down the RAF loop every time a row moves.
  const navigationRef = useRef({ items, selectedIndex, onSelect, moveSelection, gamepadSelectEnabled });
  navigationRef.current = { items, selectedIndex, onSelect, moveSelection, gamepadSelectEnabled };
  const onGamepadBackRef = useRef(onGamepadBack);
  onGamepadBackRef.current = onGamepadBack;

  useEffect(() => {
    if (!enabled) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      switch (event.code) {
        case 'ArrowUp':
        case 'KeyW':
          event.preventDefault();
          moveSelection(-1);
          break;
        case 'ArrowDown':
        case 'KeyS':
          event.preventDefault();
          moveSelection(1);
          break;
        case 'Enter':
        case 'NumpadEnter':
        case 'Space': {
          event.preventDefault();
          const item = items[selectedIndex];
          if (item && !item.disabled) onSelect(item.id);
          break;
        }
        default:
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, items, selectedIndex, moveSelection, onSelect]);

  const previousButtonsRef = useRef<Map<number, boolean[]>>(new Map());
  const activeGamepadIndexRef = useRef<number | null>(null);
  const lastStickNavRef = useRef(0);
  const blockedDirectionRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      previousButtonsRef.current.clear();
      activeGamepadIndexRef.current = null;
      lastStickNavRef.current = 0;
      blockedDirectionRef.current = false;
      return;
    }

    let rafId = 0;
    const tick = () => {
      const frame = pollGamepad();
      if (frame.connected) {
        const padIndex = frame.index;
        const now = performance.now();
        const stickUp = frame.leftStick.y < -STICK_DEADZONE;
        const stickDown = frame.leftStick.y > STICK_DEADZONE;
        const dpadUp = Boolean(frame.buttons[12]);
        const dpadDown = Boolean(frame.buttons[13]);
        const directionHeld = stickUp || stickDown || dpadUp || dpadDown;

        // Seed the edge detector on activation/controller changes. This stops
        // the A that opened a submenu from being replayed as its confirmation.
        if (activeGamepadIndexRef.current !== padIndex) {
          previousButtonsRef.current.clear();
          previousButtonsRef.current.set(padIndex, [...frame.buttons]);
          activeGamepadIndexRef.current = padIndex;
          blockedDirectionRef.current = directionHeld;
          lastStickNavRef.current = now;
        } else {
          if (blockedDirectionRef.current) {
            if (!directionHeld) blockedDirectionRef.current = false;
          } else if (directionHeld && now - lastStickNavRef.current > REPEAT_MS) {
            navigationRef.current.moveSelection(stickUp || dpadUp ? -1 : 1);
            lastStickNavRef.current = now;
          }

          const navigation = navigationRef.current;
          if (
            navigation.gamepadSelectEnabled
            && consumeButtonPress(padIndex, GAMEPAD.A, frame.buttons[GAMEPAD.A] ?? false, previousButtonsRef)
          ) {
            const item = navigation.items[navigation.selectedIndex];
            if (item && !item.disabled) navigation.onSelect(item.id);
          }

          const back = onGamepadBackRef.current;
          if (back && consumeButtonPress(padIndex, GAMEPAD.B, frame.buttons[GAMEPAD.B] ?? false, previousButtonsRef)) {
            back();
          }
        }
      } else {
        previousButtonsRef.current.clear();
        activeGamepadIndexRef.current = null;
        lastStickNavRef.current = 0;
        blockedDirectionRef.current = false;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      previousButtonsRef.current.clear();
      activeGamepadIndexRef.current = null;
      lastStickNavRef.current = 0;
      blockedDirectionRef.current = false;
    };
  }, [enabled]);
}
