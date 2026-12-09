/* ─── Volodka RPG – Virtual Analog Joystick for Touch Devices ───
 *
 * Two modes:
 *  1. Floating (default on touch): tap anywhere on the left half of the
 *     screen → the joystick base appears under the finger and follows the
 *     drag delta. Hides on release. Excludes touches that land on UI panels
 *     (`[data-panel]` or `.panel-surface`) so modal dialogs remain usable.
 *  2. Fixed (legacy): base is anchored bottom-left at all times.
 *
 * - Inner thumb follows the finger within a circular boundary.
 * - Outputs normalized X/Y (-1 to 1) via joystickStore.
 * - CSS transition spring-back to center on release.
 * - Semi-transparent cyberpunk aesthetic (cyan/neon glass morphism).
 * - Hidden on desktop; visible only on touch devices.
 * - Multi-touch safe: tracks only the pointer that initiated the drag.
 * - z-index: 42 (UI_LAYERS.MOBILE_CONTROLS).
 * - All touch targets >= 44px (Apple HIG).
 */

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { joystickStore } from '@/hooks/useVirtualJoystick';
import { useTouchDevice } from '@/hooks/useTouchDevice';
import { CYBER_CYAN_RGB } from '@/shared/constants/cyberPalette';
import { hapticLight } from '@/shared/utils/hapticFeedback';
import { getVirtualJoystickLayerZIndex } from './virtualJoystickLayout';

/* ─── Constants ─── */

/** Default dimensions; the live component scales them to the viewport. */
const OUTER_SIZE = 140;
const INNER_SIZE = 56;
/** Dead-zone radius: tiny movements below this are clamped to 0. */
const DEAD_ZONE_PX = 4;

/* ─── Styles ─── */

const outerRingBaseStyle: React.CSSProperties = {
  position: 'relative',
  width: OUTER_SIZE,
  height: OUTER_SIZE,
  borderRadius: '50%',
  border: `2px solid rgba(${CYBER_CYAN_RGB}, 0.35)`,
  background: `radial-gradient(circle, rgba(${CYBER_CYAN_RGB}, 0.06) 0%, rgba(0, 10, 20, 0.55) 100%)`,
  backdropFilter: 'blur(8px)',
  WebkitBackdropFilter: 'blur(8px)',
  touchAction: 'none',
  userSelect: 'none',
  WebkitTapHighlightColor: 'transparent',
};

function getThumbStyle(offsetX: number, offsetY: number, active: boolean, thumbSize: number): React.CSSProperties {
  const glowIntensity = active ? 0.5 : 0.2;
  return {
    position: 'absolute',
    width: thumbSize,
    height: thumbSize,
    borderRadius: '50%',
    left: '50%',
    top: '50%',
    transform: `translate(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px))`,
    border: `2px solid rgba(${CYBER_CYAN_RGB}, ${active ? 0.6 : 0.3})`,
    background: `radial-gradient(circle at 35% 35%, rgba(${CYBER_CYAN_RGB}, ${glowIntensity}) 0%, rgba(0, 20, 30, 0.7) 70%)`,
    boxShadow: `0 0 ${active ? 18 : 10}px rgba(${CYBER_CYAN_RGB}, ${glowIntensity}), 0 0 ${active ? 40 : 20}px rgba(${CYBER_CYAN_RGB}, ${glowIntensity * 0.3})`,
    // Transition is managed directly on the DOM for spring-back control
    transition: 'box-shadow 0.15s ease, border-color 0.15s ease',
    pointerEvents: 'none',
  };
}

/* ─── Component ─── */

export interface VirtualJoystickProps {
  /**
   * Floating mode: tap anywhere on the left half of the screen to summon the
   * joystick base under the finger. Hides on release.
   *
   * - `true`  (default) — floating mode (recommended for touch)
   * - `false`         — legacy fixed mode (anchored bottom-left)
   *
   * Defaults to `true`. The component is only rendered on touch devices
   * anyway (see `useTouchDevice`), so the default fits the common case.
   */
  floating?: boolean;
}

export function VirtualJoystick({ floating = true }: VirtualJoystickProps) {
  const isTouchDevice = useTouchDevice();
  const isFloating = floating;
  const [controlSize, setControlSize] = useState({ outer: OUTER_SIZE, inner: INNER_SIZE });
  const maxDisplacementRef = useRef((OUTER_SIZE - INNER_SIZE) / 2);

  // Scale the movement pad for compact phones and landscape layouts while
  // preserving a 44px+ thumb target. Re-evaluate on rotation and resize.
  useEffect(() => {
    const updateSize = () => {
      const shortSide = Math.min(window.innerWidth, window.innerHeight);
      const outer = Math.round(Math.max(108, Math.min(OUTER_SIZE, shortSide * 0.24)));
      const inner = Math.round(Math.max(44, outer * (INNER_SIZE / OUTER_SIZE)));
      setControlSize({ outer, inner });
      maxDisplacementRef.current = (outer - inner) / 2;
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);
    return () => {
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
    };
  }, []);

  // Refs for pointer tracking
  const containerRef = useRef<HTMLDivElement>(null);
  const floatingLayerRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const centerRef = useRef({ x: 0, y: 0 });

  // Thumb offset state — used only for the initial render / reset.
  // During drag, we write directly to the thumb DOM ref for zero-lag.
  const [thumbOffset, setThumbOffset] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);
  const thumbRef = useRef<HTMLDivElement>(null);

  // Floating-mode state: where the base is currently positioned (viewport
  // coords) and whether it's visible. In fixed mode this is unused.
  const [basePos, setBasePos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  /* ── Hide the floating base (used by release / blur handlers) ── */
  const hideFloatingBase = useCallback(() => {
    setBasePos((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }, []);

  // ── Apply thumb offset directly to DOM (avoids re-render during drag) ──
  const applyThumbOffset = useCallback((dx: number, dy: number) => {
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }
  }, []);

  // ── Compute center of the outer ring (fixed mode only) ──
  const updateCenter = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    centerRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  }, []);

  // ── Process pointer position → normalized joystick output ──
  const processPointer = useCallback((clientX: number, clientY: number) => {
    const cx = centerRef.current.x;
    const cy = centerRef.current.y;

    let dx = clientX - cx;
    let dy = clientY - cy;

    // Clamp to circular boundary
    const dist = Math.hypot(dx, dy);
    const maxDisplacement = maxDisplacementRef.current;
    if (dist > maxDisplacement) {
      const scale = maxDisplacement / dist;
      dx *= scale;
      dy *= scale;
    }

    // Apply dead zone
    if (dist < DEAD_ZONE_PX) {
      dx = 0;
      dy = 0;
    }

    // Normalize to -1..1 range
    const nx = dx / maxDisplacement;
    const ny = -dy / maxDisplacement; // invert Y: screen-down → negative (backward)

    // Direct DOM update for zero-lag (no transition during drag)
    if (thumbRef.current) {
      thumbRef.current.style.transition = 'box-shadow 0.15s ease, border-color 0.15s ease';
    }
    applyThumbOffset(dx, dy);

    joystickStore.set(nx, ny, true);
  }, [applyThumbOffset]);

  // ── Release handler — spring-back to center with CSS transition ──
  const releaseJoystick = useCallback(() => {
    activePointerId.current = null;
    setActive(false);
    setThumbOffset({ x: 0, y: 0 });
    joystickStore.reset();

    // Two-frame spring-back: add transition first, then animate to center.
    // This ensures the browser sees the transition before the transform change.
    if (thumbRef.current) {
      const thumb = thumbRef.current;
      // Frame 1: enable spring-back transition
      thumb.style.transition =
        'transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease, border-color 0.2s ease';
      // Frame 2: animate to center
      requestAnimationFrame(() => {
        thumb.style.transform = 'translate(-50%, -50%)';
      });
    }
  }, []);

  /* ══════════════════════════════════════════════════════════════
     FIXED-MODE HANDLERS (legacy)
     ══════════════════════════════════════════════════════════════ */

  // ── Pointer down on outer ring ──
  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      // FIX (v4.17.1): на тач-ноутбуках невидимый слой не должен ловить мышь —
      // иначе ЛКМ-взаимодействие и драг камеры мертвы в зоне джойстика.
      if (e.pointerType && e.pointerType !== 'touch') return;
      // Multi-touch safety: only track one pointer
      if (activePointerId.current !== null) return;

      e.preventDefault();
      e.stopPropagation();

      const el = containerRef.current;
      if (!el) return;

      el.setPointerCapture(e.pointerId);
      activePointerId.current = e.pointerId;

      updateCenter();
      setActive(true);
      processPointer(e.clientX, e.clientY);

      hapticLight();
    },
    [updateCenter, processPointer],
  );

  // ── Pointer move ──
  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (activePointerId.current === null) return;
      if (e.pointerId !== activePointerId.current) return;
      e.preventDefault();
      processPointer(e.clientX, e.clientY);
    },
    [processPointer],
  );

  // ── Pointer up / cancel ──
  const handlePointerEnd = useCallback(
    (e: React.PointerEvent) => {
      if (activePointerId.current === null) return;
      if (e.pointerId !== activePointerId.current) return;
      e.preventDefault();
      const el = containerRef.current;
      if (el && el.hasPointerCapture(e.pointerId)) {
        el.releasePointerCapture(e.pointerId);
      }
      releaseJoystick();
    },
    [releaseJoystick],
  );

  const handleLostPointerCapture = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerId === activePointerId.current) {
        releaseJoystick();
      }
    },
    [releaseJoystick],
  );

  /* ══════════════════════════════════════════════════════════════
     FLOATING-MODE HANDLERS
     The floating layer (left half of screen) captures the initial
     pointerdown; subsequent move/up events are routed back to the
     same layer via Pointer Capture.
     ══════════════════════════════════════════════════════════════ */

  // ── Defensive check: should this pointerdown activate the joystick? ──
  const shouldAcceptFloatingTouch = useCallback((e: React.PointerEvent): boolean => {
    if (e.button !== 0) return false;
    // FIX (v4.17.1): принимаем ТОЛЬКО палец. На touch-ноутбуках невидимый
    // слой левой половины экрана перехватывал mouse-клики (preventDefault
    // убивал mousedown) — взаимодействие и орбита камеры слева не работали.
    if (e.pointerType && e.pointerType !== 'touch') return false;
    // Multi-touch safety
    if (activePointerId.current !== null) return false;
    // Only the left half of the viewport
    if (e.clientX >= window.innerWidth / 2) return false;
    // Ignore touches that land on UI panels / dialog surfaces.
    // (Panels sit above MOBILE_CONTROLS in z-index so this is mostly a
    //  no-op, but it covers cases where a `.panel-surface` element is at
    //  the same z-index or pointer-events misbehave.)
    const target = e.target as Element | null;
    if (target && typeof target.closest === 'function') {
      if (target.closest('[data-panel], .panel-surface')) return false;
    }
    return true;
  }, []);

  const handleFloatingPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!shouldAcceptFloatingTouch(e)) return;

      e.preventDefault();
      e.stopPropagation();

      const layer = floatingLayerRef.current;
      if (!layer) return;

      layer.setPointerCapture(e.pointerId);
      activePointerId.current = e.pointerId;

      // Center the ring on the touch point so the thumb is under the finger.
      // `position: fixed` is used for the base in floating mode so the
      // wrapper's safe-area-inset padding doesn't shift it.
      centerRef.current = { x: e.clientX, y: e.clientY };
      setBasePos({ x: e.clientX, y: e.clientY, visible: true });
      setActive(true);
      processPointer(e.clientX, e.clientY);

      hapticLight();
    },
    [shouldAcceptFloatingTouch, processPointer],
  );

  const handleFloatingPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (activePointerId.current === null) return;
      if (e.pointerId !== activePointerId.current) return;
      e.preventDefault();
      processPointer(e.clientX, e.clientY);
    },
    [processPointer],
  );

  const handleFloatingPointerEnd = useCallback(
    (e: React.PointerEvent) => {
      if (activePointerId.current === null) return;
      if (e.pointerId !== activePointerId.current) return;
      e.preventDefault();
      const layer = floatingLayerRef.current;
      if (layer && layer.hasPointerCapture(e.pointerId)) {
        layer.releasePointerCapture(e.pointerId);
      }
      releaseJoystick();
      hideFloatingBase();
    },
    [releaseJoystick, hideFloatingBase],
  );

  const handleFloatingLostPointerCapture = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerId === activePointerId.current) {
        releaseJoystick();
        hideFloatingBase();
      }
    },
    [releaseJoystick, hideFloatingBase],
  );

  /* ══════════════════════════════════════════════════════════════
     SHARED LIFECYCLE (blur / visibility)
     ══════════════════════════════════════════════════════════════ */

  // ── Reset on blur / visibility / orientation changes ──
  useEffect(() => {
    const resetTouchOwnership = () => {
      // Mobile browsers do not consistently deliver pointercancel when the
      // viewport rotates or the page is backgrounded. Release capture
      // explicitly so a stale pointer cannot retain joystick ownership.
      const pointerId = activePointerId.current;
      activePointerId.current = null;
      const captureTarget = isFloating ? floatingLayerRef.current : containerRef.current;
      if (pointerId !== null && captureTarget?.hasPointerCapture(pointerId)) {
        captureTarget.releasePointerCapture(pointerId);
      }
      releaseJoystick();
      hideFloatingBase();
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') resetTouchOwnership();
    };
    window.addEventListener('blur', resetTouchOwnership);
    window.addEventListener('orientationchange', resetTouchOwnership);
    window.addEventListener('pagehide', resetTouchOwnership);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', resetTouchOwnership);
      window.removeEventListener('orientationchange', resetTouchOwnership);
      window.removeEventListener('pagehide', resetTouchOwnership);
      document.removeEventListener('visibilitychange', onVisibility);
      resetTouchOwnership();
    };
  }, [isFloating, releaseJoystick, hideFloatingBase]);

  // ── Hidden on desktop ──
  if (!isTouchDevice) return null;

  /* ── Base element style depends on mode ── */
  const baseStyle: React.CSSProperties = isFloating
    ? {
        // Floating: position: fixed (viewport-relative, bypasses the
        // wrapper's safe-area padding). Base is hidden until a touch lands.
        ...outerRingBaseStyle,
        // Keep the visual pad viewport-anchored. The shared base style's
        // position: relative is only for its absolutely positioned thumb.
        position: 'fixed',
        left: basePos.x - controlSize.outer / 2,
        top: basePos.y - controlSize.outer / 2,
        pointerEvents: 'none', // visual only — floating layer handles events
        opacity: basePos.visible ? 1 : 0,
        transition: 'opacity 0.12s ease',
        touchAction: 'none',
        animation: 'none',
        width: controlSize.outer,
        height: controlSize.outer,
      }
    : {
        // Fixed (legacy): anchored bottom-left of wrapper.
        ...outerRingBaseStyle,
        // Fixed mode is anchored to the viewport wrapper's bottom-left.
        position: 'absolute',
        bottom: 24,
        left: 24,
        pointerEvents: 'auto',
        touchAction: 'none',
        animation: active ? 'none' : 'vj-pulse 3s ease-in-out infinite',
        boxShadow: `0 0 20px rgba(${CYBER_CYAN_RGB}, 0.12), inset 0 0 24px rgba(${CYBER_CYAN_RGB}, 0.05)`,
        width: controlSize.outer,
        height: controlSize.outer,
      };

  // Thumb always renders from React state; during drag the DOM is
  // updated directly for zero-lag, so the React style is just the fallback.

  return (
    <div
      className="fixed inset-0"
      style={{
        zIndex: getVirtualJoystickLayerZIndex(isFloating),
        pointerEvents: 'none',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
      data-testid="virtual-joystick-layer"
      aria-hidden="true"
    >
      {isFloating && (
        /* Invisible left-half layer that captures the initial pointerdown
         * and (via Pointer Capture) subsequent move/up events. */
        <div
          ref={floatingLayerRef}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: '50%',
            height: '100%',
            pointerEvents: 'auto',
            touchAction: 'none',
            // Transparent — purely a touch surface, no visual.
            background: 'transparent',
          }}
          data-testid="virtual-joystick-floating-layer"
          // FIX (v4.17.1): слой помечен как exploration-UI — иначе
          // isCanvasAreaTarget() считал его «областью канваса», и драг
          // джойстика вращал камеру (window touchstart в орбит-инпуте).
          data-exploration-ui=""
          aria-hidden="true"
          onPointerDown={handleFloatingPointerDown}
          onPointerMove={handleFloatingPointerMove}
          onPointerUp={handleFloatingPointerEnd}
          onPointerCancel={handleFloatingPointerEnd}
          onLostPointerCapture={handleFloatingLostPointerCapture}
        />
      )}
      <div
        ref={containerRef}
        style={baseStyle}
        onPointerDown={isFloating ? undefined : handlePointerDown}
        onPointerMove={isFloating ? undefined : handlePointerMove}
        onPointerUp={isFloating ? undefined : handlePointerEnd}
        onPointerCancel={isFloating ? undefined : handlePointerEnd}
        onLostPointerCapture={isFloating ? undefined : handleLostPointerCapture}
        role="slider"
        aria-label="Виртуальный джойстик — управление перемещением"
        data-exploration-ui=""
        aria-valuetext={active
          ? `Направление: X ${joystickStore.getState().x.toFixed(1)}, Y ${joystickStore.getState().y.toFixed(1)}`
          : 'Центр'
        }
        aria-valuemin={-1}
        aria-valuemax={1}
        tabIndex={-1}
        data-testid="virtual-joystick"
      >
        {/* Inner thumb */}
        <div
          ref={thumbRef}
          style={getThumbStyle(thumbOffset.x, thumbOffset.y, active, controlSize.inner)}
          aria-hidden="true"
        />

        {/* Directional indicators (subtle crosshair arrows) — only in
            fixed mode; in floating mode the base is hidden between touches
            so the crosshair would flash on every tap. */}
        {!isFloating && !active && (
          <svg
            className="absolute inset-0 pointer-events-none"
            viewBox={`0 0 ${controlSize.outer} ${controlSize.outer}`}
            fill="none"
            aria-hidden="true"
          >
            {/* Forward (up) */}
            <path
              d={`M ${controlSize.outer / 2} 14 L ${controlSize.outer / 2 - 6} 24 L ${controlSize.outer / 2 + 6} 24 Z`}
              fill={`rgba(${CYBER_CYAN_RGB}, 0.25)`}
            />
            {/* Backward (down) */}
            <path
              d={`M ${controlSize.outer / 2} ${controlSize.outer - 14} L ${controlSize.outer / 2 - 6} ${controlSize.outer - 24} L ${controlSize.outer / 2 + 6} ${controlSize.outer - 24} Z`}
              fill={`rgba(${CYBER_CYAN_RGB}, 0.15)`}
            />
            {/* Left */}
            <path
              d={`M 14 ${controlSize.outer / 2} L 24 ${controlSize.outer / 2 - 6} L 24 ${controlSize.outer / 2 + 6} Z`}
              fill={`rgba(${CYBER_CYAN_RGB}, 0.15)`}
            />
            {/* Right */}
            <path
              d={`M ${controlSize.outer - 14} ${controlSize.outer / 2} L ${controlSize.outer - 24} ${controlSize.outer / 2 - 6} L ${controlSize.outer - 24} ${controlSize.outer / 2 + 6} Z`}
              fill={`rgba(${CYBER_CYAN_RGB}, 0.15)`}
            />
          </svg>
        )}
      </div>
    </div>
  );
}

/* ─── Keyframe Animation (injected once) ─── */

if (typeof document !== 'undefined' && !document.getElementById('vj-keyframes')) {
  const style = document.createElement('style');
  style.id = 'vj-keyframes';
  style.textContent = `
    @keyframes vj-pulse {
      0%, 100% {
        box-shadow: 0 0 20px rgba(${CYBER_CYAN_RGB}, 0.10), inset 0 0 24px rgba(${CYBER_CYAN_RGB}, 0.04);
        border-color: rgba(${CYBER_CYAN_RGB}, 0.30);
      }
      50% {
        box-shadow: 0 0 32px rgba(${CYBER_CYAN_RGB}, 0.22), inset 0 0 30px rgba(${CYBER_CYAN_RGB}, 0.08);
        border-color: rgba(${CYBER_CYAN_RGB}, 0.50);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      @keyframes vj-pulse {
        0%, 100% { opacity: 1; }
      }
    }
  `;
  document.head.appendChild(style);
}
