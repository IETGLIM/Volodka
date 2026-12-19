/**
 * Pre-draw frame budget orchestrator — one R3F useFrame per pipeline phase.
 * Soft-skips non-critical ticks when cumulative work exceeds FRAME_BUDGET_MS
 * (critical: interaction / player / npc / camera — see types.ts).
 * Rapier physics steps at FRAME_PHYSICS_R3F_PRIORITY (0) between pre/post physics.
 * Post-render ticks run via PostFrameBudgetRunner (+1000) and are never skipped.
 * Components register via useFrameTick() / usePostFrameTick().
 */

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { getGameSnapshot } from '@/engine/StateDispatcher';
import { runFrameBudgetForPhase } from '@/engine/frame/FrameBudgetRegistry';
import { isFrameSimulationActive } from '@/engine/frame/frameVisibility';
import {
  createFrameGameSnapshotMemo,
  setLatestFrameGameSnapshot,
  DEFAULT_FRAME_GAME_SNAPSHOT,
} from '@/engine/frame/frameGameSnapshot';
import { resetFrameProfilerCounters } from '@/engine/frame/frameProfilerCounters';
import {
  FRAME_PHASE_R3F_PRIORITY,
  type FrameTickContext,
} from '@/engine/frame/types';

export function FrameBudgetRunner() {
  const frameIndexRef = useRef(0);
  const frameCtxRef = useRef<FrameTickContext>({
    state: {} as FrameTickContext['state'],
    delta: 1 / 60,
    rawDelta: 1 / 60,
    game: DEFAULT_FRAME_GAME_SNAPSHOT,
  });

  useFrame((state, delta) => {
    if (!isFrameSimulationActive()) return;

    resetFrameProfilerCounters();
    frameIndexRef.current += 1;
    // FIX (perf GC): мутируем поля контекста вместо спреда
    // { ...frameCtxRef.current, ... } — 2 спреда × 60fps ≈ 120 лишних
    // аллокаций/сек + мусор для GC. game-снапшот создаётся один раз
    // здесь (pre_physics) и переиспользуется пост-фазами этого же кадра.
    frameCtxRef.current.state = state;
    frameCtxRef.current.rawDelta = delta;
    frameCtxRef.current.delta = Math.min(delta, 0.05);
    // PERF (v4.40): снапшот мемоизирован по ссылке стора — пока стор не
    // мутировал, переиспользуется прошлый объект (0 аллокаций/кадр).
    frameCtxRef.current.game = createFrameGameSnapshotMemo(getGameSnapshot());
    setLatestFrameGameSnapshot(frameCtxRef.current.game);
    // ВРЕМЕННАЯ DEV-диагностика (домен «медленное движение»): живые дельты кадра.
    if (import.meta.env.DEV) {
      const w = window as unknown as { __volodkaFrame?: { rawDelta: number; dt: number; t: number; index: number } };
      w.__volodkaFrame = { rawDelta: delta, dt: frameCtxRef.current.delta, t: performance.now(), index: frameIndexRef.current };
    }
    runFrameBudgetForPhase(frameCtxRef.current, 'pre_physics');
  }, FRAME_PHASE_R3F_PRIORITY.pre_physics);

  useFrame((state, delta) => {
    if (!isFrameSimulationActive()) return;

    frameCtxRef.current.state = state;
    frameCtxRef.current.rawDelta = delta;
    frameCtxRef.current.delta = Math.min(delta, 0.05);
    runFrameBudgetForPhase(frameCtxRef.current, 'post_physics');
  }, FRAME_PHASE_R3F_PRIORITY.post_physics);

  useFrame((state, delta) => {
    if (!isFrameSimulationActive()) return;

    frameCtxRef.current.state = state;
    frameCtxRef.current.rawDelta = delta;
    frameCtxRef.current.delta = Math.min(delta, 0.05);
    runFrameBudgetForPhase(frameCtxRef.current, 'pre_render');
  }, FRAME_PHASE_R3F_PRIORITY.pre_render);

  return null;
}
