import { describe, expect, it } from 'vitest';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';
import { getSceneStreetDressingUrls } from './streetDressingGpuUrls';
import { isSceneAssetSystemAllowed } from '@/config/assetOwnership';

describe('streetDressingGpuUrls', () => {
  it('omits only declared High-only hero setpieces from Low/Medium warmup', () => {
    const lite = getSceneStreetDressingUrls('street_night', 'lite');
    const high = getSceneStreetDressingUrls('street_night', 'highUltra');

    const highOnlyUrls = [
      POLYHAVEN_MODELS.streetLamp,
      POLYHAVEN_MODELS.utilityBox,
      POLYHAVEN_MODELS.powerBox,
      POLYHAVEN_MODELS.exteriorAirconUnit,
      POLYHAVEN_MODELS.securityCamera,
    ];

    for (const url of highOnlyUrls) {
      expect(lite, url).not.toContain(url);
      expect(high, url).toContain(url);
    }

    // Architecture and ordinary street dressing remain available on Lite.
    expect(lite).toContain(POLYHAVEN_MODELS.urbanFacade);
    expect(lite).toContain(POLYHAVEN_MODELS.bench);
    expect(lite).toContain(POLYHAVEN_MODELS.streetLampAlt);
  });

  it('assigns street hero GLBs to the StreetVisual renderer', () => {
    expect(isSceneAssetSystemAllowed('street_night', 'street_setpiece', 'SceneVisual')).toBe(true);
    expect(isSceneAssetSystemAllowed('street_night', 'street_setpiece', 'SceneInteriorAssets')).toBe(false);
  });

  it('does not apply street_night ownership to city_square', () => {
    expect(getSceneStreetDressingUrls('city_square', 'lite')).toEqual(
      getSceneStreetDressingUrls('city_square'),
    );
  });
});
