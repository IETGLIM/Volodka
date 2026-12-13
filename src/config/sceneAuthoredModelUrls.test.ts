import { describe, expect, it } from 'vitest';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';
import {
  getAllSceneAuthoredModelUrls,
  getSceneAuthoredModelUrls,
} from './sceneAuthoredModelUrls';

describe('sceneAuthoredModelUrls', () => {
  it('records direct Volodka room furniture URLs, including models outside PropModelRegistry', () => {
    const urls = getSceneAuthoredModelUrls('volodka_room');
    expect(urls).toEqual(expect.arrayContaining([
      POLYHAVEN_MODELS.gothicBed,
      POLYHAVEN_MODELS.armChair,
      POLYHAVEN_MODELS.hangingPictureFrame,
      POLYHAVEN_MODELS.shutterWindow,
      POLYHAVEN_MODELS.paintedWoodenTable,
      POLYHAVEN_MODELS.deskLampArm,
      POLYHAVEN_MODELS.cassettePlayer,
      POLYHAVEN_MODELS.paintedWoodenCabinet,
    ]));
    expect(urls).toHaveLength(8);
  });

  it('retains shared room/office furniture in both scene keep-sets', () => {
    for (const url of [POLYHAVEN_MODELS.armChair, POLYHAVEN_MODELS.paintedWoodenTable]) {
      expect(getSceneAuthoredModelUrls('volodka_room')).toContain(url);
      expect(getSceneAuthoredModelUrls('office_day')).toContain(url);
    }
    expect(getSceneAuthoredModelUrls('office_day', 'highUltra')).toHaveLength(2);
    expect(getSceneAuthoredModelUrls('office_day', 'lite')).toEqual([]);
    expect(getSceneAuthoredModelUrls('volodka_room', 'lite')).toHaveLength(8);
  });

  it('publishes a deduplicated cleanup list for quality changes', () => {
    const all = getAllSceneAuthoredModelUrls();
    expect(all).toContain(POLYHAVEN_MODELS.gothicBed);
    expect(all).toContain(POLYHAVEN_MODELS.hangingPictureFrame);
    expect(new Set(all).size).toBe(all.length);
  });
});
