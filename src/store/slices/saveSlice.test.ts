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
