import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSaveSlice } from './saveSlice';

const mocks = vi.hoisted(() => ({
  applyCombinedPatch: vi.fn(),
  emitGameLoaded: vi.fn(),
  emitGameSaved: vi.fn(),
  emitGameSystemAlert: vi.fn(),
  emitPlaythroughReset: vi.fn(),
  getCombinedGameState: vi.fn(),
  invalidateCombinedGameStateCache: vi.fn(),
  isInteractionLockedFromStore: vi.fn(),
  syncPlayerTransformBeforeSave: vi.fn(),
  pickSavePayload: vi.fn(),
  resolveSaveFromStorage: vi.fn(),
  writeSaveToLocalStorage: vi.fn(),
}));

vi.mock('../storeEffects', () => ({
  emitGameLoaded: mocks.emitGameLoaded,
  emitGameSaved: mocks.emitGameSaved,
  emitGameSystemAlert: mocks.emitGameSystemAlert,
  emitPlaythroughReset: mocks.emitPlaythroughReset,
}));

vi.mock('../persistedState', () => ({
  captureNewPlaythroughCarry: vi.fn(),
  createNewPlaythroughResetPatch: vi.fn(),
  pickSavePayload: mocks.pickSavePayload,
  storePatchFromSave: vi.fn(),
}));

vi.mock('../patchState', () => ({
  applyCombinedPatch: mocks.applyCombinedPatch,
}));

vi.mock('../storeBindings', () => ({
  getCombinedGameState: mocks.getCombinedGameState,
  invalidateCombinedGameStateCache: mocks.invalidateCombinedGameStateCache,
}));

vi.mock('../storeEngineHost', () => ({
  isInteractionLockedFromStore: mocks.isInteractionLockedFromStore,
  syncPlayerTransformBeforeSave: mocks.syncPlayerTransformBeforeSave,
  resetEngineRuntimeFromStore: vi.fn(),
  resetGuidedStoryFromStore: vi.fn(),
  resetSceneLoadedGateFromStore: vi.fn(),
}));

vi.mock('../playerXpBatch', () => ({
  resetPlayerXpBatch: vi.fn(),
}));

vi.mock('@/shared/explorationAutoCloseTimers', () => ({
  clearAutoCloseTimers: vi.fn(),
}));

vi.mock('./saveStorage', () => ({
  resolveSaveFromStorage: mocks.resolveSaveFromStorage,
  writeSaveToLocalStorage: mocks.writeSaveToLocalStorage,
}));

vi.mock('@/shared/gameBridge/gameActionBridge', () => ({
  dispatchGameAction: vi.fn(),
}));

vi.mock('@/shared/utils/devLog', () => ({
  devWarn: vi.fn(),
}));

describe('saveGame failure handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCombinedGameState.mockReturnValue({
      activeCutsceneId: null,
      combatActive: false,
    });
    mocks.isInteractionLockedFromStore.mockReturnValue(false);
    mocks.writeSaveToLocalStorage.mockReturnValue(true);
  });

  it('captures the live player transform before creating the save snapshot', () => {
    const initialState = { activeCutsceneId: null, combatActive: false };
    const updatedState = {
      ...initialState,
      exploration: {
        currentSceneId: 'volodka_room',
        playerPosition: [4.5, 0.01, -2.25],
        playerRotation: 1.2,
        timeOfDay: 8,
        npcStates: {},
      },
    };
    const order: string[] = [];
    mocks.getCombinedGameState
      .mockReturnValueOnce(initialState)
      .mockReturnValue(updatedState);
    mocks.syncPlayerTransformBeforeSave.mockImplementation(() => {
      order.push('capture-live-transform');
    });
    mocks.pickSavePayload.mockImplementation((state) => {
      order.push('serialize-snapshot');
      expect(state).toBe(updatedState);
      return { currentNodeId: 'start' };
    });

    const actions = createSaveSlice(vi.fn() as never, vi.fn() as never, {} as never);
    const outcome = actions.saveGame();

    expect(outcome.status).toBe('saved');
    expect(order).toEqual(['capture-live-transform', 'serialize-snapshot']);
    expect(mocks.writeSaveToLocalStorage).toHaveBeenCalledOnce();
  });

  it('does not capture live transform when saving is blocked by a cutscene', () => {
    mocks.getCombinedGameState.mockReturnValue({
      activeCutsceneId: 'intro_wakeup',
      combatActive: false,
    });

    const actions = createSaveSlice(vi.fn() as never, vi.fn() as never, {} as never);

    expect(actions.saveGame()).toEqual({
      status: 'skipped',
      reason: 'cutscene',
    });
    expect(mocks.syncPlayerTransformBeforeSave).not.toHaveBeenCalled();
  });

  it('returns a typed failure and system alert when snapshot validation throws', () => {
    mocks.pickSavePayload.mockImplementation(() => {
      throw new Error('Invalid persisted game state');
    });

    const actions = createSaveSlice(vi.fn() as never, vi.fn() as never, {} as never);

    expect(actions.saveGame()).toEqual({
      status: 'failed',
      reason: 'serialize',
    });
    expect(mocks.emitGameSystemAlert).toHaveBeenCalledWith({
      kind: 'save_failed',
      message: 'Не удалось подготовить данные сохранения.',
    });
    expect(mocks.writeSaveToLocalStorage).not.toHaveBeenCalled();
    expect(mocks.emitGameSaved).not.toHaveBeenCalled();
  });
});
