import { afterEach, describe, expect, it } from 'vitest';
import {
  bindStoreLifecycleHost,
  readLiveGamePhaseFromEngine,
  resetStoreLifecycleHostForTests,
} from './storeLifecycleHost';

describe('storeLifecycleHost live phase bridge', () => {
  afterEach(() => resetStoreLifecycleHostForTests());

  it('returns the synchronous phase supplied by the live store reader', () => {
    bindStoreLifecycleHost({
      resetPlayerXpBatch: () => {},
      readLiveGamePhase: () => 'cutscene',
    });

    expect(readLiveGamePhaseFromEngine()).toBe('cutscene');
  });

  it('returns null before bootstrap binds the store host', () => {
    expect(readLiveGamePhaseFromEngine()).toBeNull();
  });

  it('fails closed if the live store reader throws during teardown', () => {
    bindStoreLifecycleHost({
      resetPlayerXpBatch: () => {},
      readLiveGamePhase: () => { throw new Error('store unavailable'); },
    });

    expect(readLiveGamePhaseFromEngine()).toBeNull();
  });
});
