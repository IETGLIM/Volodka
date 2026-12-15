import { describe, expect, it } from 'vitest';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';
import {
  getAllSceneAuthoredModelUrls,
  getSceneAuthoredModelUrls,
} from './sceneAuthoredModelUrls';

describe('sceneAuthoredModelUrls', () => {
  it('records all eight direct Volodka room furniture URLs, including models outside PropModelRegistry', () => {
    const urls = getSceneAuthoredModelUrls('volodka_room');
    expect(urls).toEqual(expect.arrayContaining([
      POLYHAVEN_MODELS.oldBedFrame,
      POLYHAVEN_MODELS.armChair,
      POLYHAVEN_MODELS.hangingPictureFrame,
      POLYHAVEN_MODELS.shutterWindow,
      POLYHAVEN_MODELS.paintedWoodenTable,
      POLYHAVEN_MODELS.deskLampArm,
      POLYHAVEN_MODELS.cassettePlayer,
      POLYHAVEN_MODELS.paintedWoodenCabinet,
    ]));
    expect(urls).toHaveLength(8);
    expect(urls).not.toContain('/models/polyhaven/GothicBed_01/GothicBed_01_1k.glb');
  });

  it('does not claim dormant office authored props as active scene consumers', () => {
    // OfficeDesk's authored branch is gated by useAuthoredShell, which is
    // false because the Kenney office model is an exterior-building impostor.
    expect(getSceneAuthoredModelUrls('office_day')).toEqual([]);
  });

  it('publishes a deduplicated cleanup list for quality changes', () => {
    const all = getAllSceneAuthoredModelUrls();
    expect(all).toContain(POLYHAVEN_MODELS.oldBedFrame);
    expect(all).toContain(POLYHAVEN_MODELS.hangingPictureFrame);
    expect(new Set(all).size).toBe(all.length);
  });
});
