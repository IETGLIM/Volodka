import { useEffect, useRef } from 'react';
import { CanvasTexture, Group, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import { useGameStore } from '@/store/gameStore';
import { eventBus } from '@/engine/EventBus';

export interface VolodkaRoomAnimationRefs {
  fanGroupRef: React.RefObject<Group | null>;
  ledRef: React.RefObject<MeshStandardMaterial | null>;
  ledTimeRef: React.MutableRefObject<number>;
  terminalTexRef: React.MutableRefObject<CanvasTexture | null>;
  zabbixAlertRef: React.RefObject<MeshStandardMaterial | null>;
  neuroHologramMaterialRef: React.RefObject<MeshStandardMaterial | null>;
  roomDoorRef: React.RefObject<Group | null>;
  bedBlanketRef: React.RefObject<Group | null>;
  bedBlanketMeshRef: React.RefObject<Mesh | null>;
  roomWardrobeDoorRef: React.RefObject<Group | null>;
  keyboardGroupRef: React.RefObject<Group | null>;
  mouseGroupRef: React.RefObject<Group | null>;
}

/** Interactive object toggles + desk/room animation tick for Volodka's room. */
export function useVolodkaRoomAnimations(refs: VolodkaRoomAnimationRefs): void {
  const deskActionRemainingRef = useRef(0);
  const deskActionElapsedRef = useRef(0);
  const keyboardBaseYRef = useRef<number | null>(null);
  const mouseBasePositionRef = useRef<[number, number, number] | null>(null);
  const mouseBaseRotationZRef = useRef<number | null>(null);
  const blanketProgressRef = useRef(0);
  const blanketTargetRef = useRef(0);
  const blanketBaseVerticesRef = useRef<Float32Array | null>(null);
  const blanketShapeProgressRef = useRef(-1);

  useEffect(() => {
    const unsub = eventBus.on('object:interact', (payload) => {
      if (payload.objectId === 'room_door' || payload.objectId === 'room_wardrobe') {
        useGameStore.getState().toggleInteractiveObject(payload.objectId);
      }

      // Desk and terminal interactions trigger a short burst of physical input:
      // key presses and a small mouse movement, rather than a static workstation.
      if (
        payload.sceneId === 'volodka_room' &&
        ['room_desk', 'room_terminal', 'room_sync_terminal', 'room_password_crack'].includes(payload.objectId)
      ) {
        deskActionRemainingRef.current = 1.35;
        deskActionElapsedRef.current = 0;
      }
    });
    const resetBlanket = () => {
      blanketProgressRef.current = 0;
      blanketTargetRef.current = 0;
      const blanket = refs.bedBlanketRef.current;
      if (blanket) {
        blanket.position.set(1.78, 0.625, 2.05);
        blanket.rotation.set(0, 0, 0);
      }
    };
    const onTimelineStart = (payload: { def: { id: string } }) => {
      if (payload.def.id === 'intro_wakeup') resetBlanket();
    };
    const onTimelinePhase = (payload: { timelineId: string; phaseId: string }) => {
      if (payload.timelineId !== 'intro_wakeup') return;
      if (payload.phaseId === 'rise') blanketTargetRef.current = 0.28;
      if (payload.phaseId === 'dismount') blanketTargetRef.current = 1;
      if (['standing', 'walking', 'sitting', 'settle', 'monitor', 'handoff'].includes(payload.phaseId)) {
        blanketTargetRef.current = 1;
      }
    };
    const onTimelineEnd = (payload: { timelineId: string }) => {
      if (payload.timelineId === 'intro_wakeup') blanketTargetRef.current = 1;
    };
    const offStart = eventBus.on('cinematic:timeline_start', onTimelineStart);
    const offPhase = eventBus.on('cinematic:timeline_phase', onTimelinePhase);
    const offSkip = eventBus.on('cinematic:timeline_skip', onTimelineEnd);
    const offComplete = eventBus.on('cinematic:timeline_complete', onTimelineEnd);
    return () => {
      unsub();
      offStart();
      offPhase();
      offSkip();
      offComplete();
    };
  }, [refs.bedBlanketRef]);

  useFrameTick('misc', ({ delta }) => {
    const blanket = refs.bedBlanketRef.current;
    if (blanket) {
      const blend = 1 - Math.exp(-delta * 2.8);
      blanketProgressRef.current = MathUtils.lerp(blanketProgressRef.current, blanketTargetRef.current, blend);
      const progress = blanketProgressRef.current;
      // The sheet changes shape while it slips: its free edge gathers into
      // soft folds instead of translating as one rigid, perfectly planar slab.
      const cloth = refs.bedBlanketMeshRef.current;
      if (cloth && Math.abs(progress - blanketShapeProgressRef.current) > 0.001) {
        const position = cloth.geometry.attributes.position;
        const vertices = position.array as Float32Array;
        if (!blanketBaseVerticesRef.current || blanketBaseVerticesRef.current.length !== vertices.length) {
          blanketBaseVerticesRef.current = vertices.slice();
        }
        const base = blanketBaseVerticesRef.current;
        for (let i = 0; i < position.count; i++) {
          const offset = i * 3;
          const x = base[offset];
          const y = base[offset + 1];
          const edge = Math.min(1, Math.abs(y) / 0.86);
          const side = Math.min(1, Math.abs(x) / 0.67);
          const gather = Math.pow(edge, 2.4) * progress;
          const folds = Math.sin(y * 17 + x * 8 + progress * 5) * 0.018 * gather
            + Math.sin(y * 29 - x * 11) * 0.009 * gather;
          const liftedHem = 0.045 * Math.pow(side, 2.2) * progress;
          vertices[offset + 2] = base[offset + 2] - 0.055 * gather + folds + liftedHem;
        }
        position.needsUpdate = true;
        cloth.geometry.computeVertexNormals();
        blanketShapeProgressRef.current = progress;
      }
      blanket.position.x = 1.78 - 0.38 * progress;
      blanket.position.y = 0.625 - 0.025 * progress + 0.025 * Math.sin(progress * Math.PI);
      blanket.position.z = 2.05 + 0.18 * progress;
      blanket.rotation.x = 0.035 * progress;
      blanket.rotation.y = -0.02 * progress;
      blanket.rotation.z = -0.12 * progress;
    }

    const keyboard = refs.keyboardGroupRef.current;
    const mouse = refs.mouseGroupRef.current;
    if (keyboard && keyboardBaseYRef.current === null) keyboardBaseYRef.current = keyboard.position.y;
    if (mouse && mouseBasePositionRef.current === null) {
      mouseBasePositionRef.current = [mouse.position.x, mouse.position.y, mouse.position.z];
      mouseBaseRotationZRef.current = mouse.rotation.z;
    }

    if (deskActionRemainingRef.current > 0) {
      deskActionRemainingRef.current = Math.max(0, deskActionRemainingRef.current - delta);
      deskActionElapsedRef.current += delta;
      const fade = Math.min(1, deskActionRemainingRef.current / 0.22);
      const typingTap = Math.pow(Math.max(0, Math.sin(deskActionElapsedRef.current * 38)), 10) * fade;
      if (keyboard && keyboardBaseYRef.current !== null) {
        keyboard.position.y = keyboardBaseYRef.current - 0.005 * typingTap;
      }
      if (mouse && mouseBasePositionRef.current && mouseBaseRotationZRef.current !== null) {
        const glide = Math.sin(deskActionElapsedRef.current * 7) * fade;
        mouse.position.x = mouseBasePositionRef.current[0] + glide * 0.012;
        mouse.rotation.z = mouseBaseRotationZRef.current + glide * 0.025;
      }
    } else {
      if (keyboard && keyboardBaseYRef.current !== null) keyboard.position.y = keyboardBaseYRef.current;
      if (mouse && mouseBasePositionRef.current && mouseBaseRotationZRef.current !== null) {
        mouse.position.set(...mouseBasePositionRef.current);
        mouse.rotation.z = mouseBaseRotationZRef.current;
      }
    }

    if (refs.fanGroupRef.current) {
      // Keep the angle bounded during long sessions; an ever-growing Euler
      // value eventually loses precision even though the fan is periodic.
      refs.fanGroupRef.current.rotation.y =
        (refs.fanGroupRef.current.rotation.y + delta * 4.0) % (Math.PI * 2);
    }

    // Both LED patterns repeat together every 2 seconds (0.5s and 2/3s
    // periods). Wrapping the shared clock prevents unbounded growth without
    // changing either animation's phase.
    refs.ledTimeRef.current = (refs.ledTimeRef.current + delta) % 2;
    if (refs.ledRef.current) {
      const phase = (refs.ledTimeRef.current * 2) % 1;
      refs.ledRef.current.emissiveIntensity = phase < 0.15 ? 3.0 : 0.3;
    }

    if (refs.terminalTexRef.current) {
      refs.terminalTexRef.current.offset.y += delta * 0.04;
      if (refs.terminalTexRef.current.offset.y > 1.0) {
        refs.terminalTexRef.current.offset.y -= 1.0;
      }
    }
    if (refs.zabbixAlertRef.current) {
      const blink = (refs.ledTimeRef.current * 1.5) % 1;
      refs.zabbixAlertRef.current.emissiveIntensity = blink < 0.5 ? 3.2 : 0.4;
    }

    // The low-power NeuroSintez projection breathes unevenly and occasionally
    // drops a scan band. The two-second clock wraps on exact phase boundaries,
    // so the material never pops when a long-running room scene loops.
    if (refs.neuroHologramMaterialRef.current) {
      const t = refs.ledTimeRef.current;
      const slowPulse = Math.sin(t * Math.PI);
      const microPulse = Math.sin(t * Math.PI * 3 + 0.7);
      const dropout = MathUtils.smoothstep(Math.sin(t * Math.PI * 7 + 1.1), 0.94, 0.995);
      refs.neuroHologramMaterialRef.current.opacity =
        0.58 * (0.93 + slowPulse * 0.07) * (1 - dropout * 0.55);
      refs.neuroHologramMaterialRef.current.emissiveIntensity =
        0.42 + microPulse * 0.08 - dropout * 0.26;
    }

    const states = useGameStore.getState().interactiveObjectStates;

    if (refs.roomDoorRef.current) {
      const doorOpen = states['room_door'] ?? false;
      const targetY = doorOpen ? -Math.PI / 2 : 0;
      refs.roomDoorRef.current.rotation.y = MathUtils.lerp(
        refs.roomDoorRef.current.rotation.y,
        targetY,
        1 - Math.exp(-delta * 5),
      );
    }

    if (refs.roomWardrobeDoorRef.current) {
      const wardrobeOpen = states['room_wardrobe'] ?? false;
      const targetY = wardrobeOpen ? Math.PI / 3 : 0;
      refs.roomWardrobeDoorRef.current.rotation.y = MathUtils.lerp(
        refs.roomWardrobeDoorRef.current.rotation.y,
        targetY,
        1 - Math.exp(-delta * 5),
      );
    }
  });
}
