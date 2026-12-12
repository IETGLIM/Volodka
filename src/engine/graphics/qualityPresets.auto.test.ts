import { afterEach, describe, expect, it, vi } from 'vitest';
import { setSessionAutoResolvedTier, setSessionForcedPreset, clearAllSessionQualityOverrides } from './autoQualitySession';
import { setGfxPressureLevel, resetGfxPressureLevel } from './gfxPressureState';
import {
  QUALITY_PRESETS,
  applyGfxPressureToPreset,
  capQualityTierForGpuMemory,
  capQualityTierForPixelBudget,
  detectAutoQualityPreset,
  isPostProcessingEnabled,
  getTextureAnisotropy,
  getEffectiveShadowMapResolution,
  getCurrentQualityPreset,
  isRuntimeQualityPressureActive,
  resetBatteryQualityCapForTests,
  setBatteryQualityCapForTests,
} from './qualityPresets';

describe('capQualityTierForPixelBudget', () => {
  it('caps ultra to medium on very large framebuffers', () => {
    expect(capQualityTierForPixelBudget('ultra', 25_000_000)).toBe('medium');
  });

  it('caps high when pixel budget exceeds high threshold', () => {
    // PIXEL_BUDGET_HIGH_MAX is now 12M (was 8M) — 9M is under the threshold.
    // 13M should trigger the cap.
    expect(capQualityTierForPixelBudget('high', 13_000_000)).toBe('medium');
  });
});

describe('detectAutoQualityPreset iPhone-class', () => {
  it('starts low on narrow CSS viewport (390px)', () => {
    resetBatteryQualityCapForTests();
    expect(detectAutoQualityPreset(390, 3, 844)).toBe('low');
  });

  it('caps mistaken device-pixel width via pixel budget + DPR', () => {
    resetBatteryQualityCapForTests();
    expect(capQualityTierForGpuMemory('high', 3, 4)).toBe('medium');
    expect(detectAutoQualityPreset(1170, 3, 2532)).toBe('medium');
  });
});

describe('isPostProcessingEnabled', () => {
  it('blocks postfx on low preset even when user toggle is on', () => {
    expect(isPostProcessingEnabled(QUALITY_PRESETS.low, true)).toBe(false);
    expect(isPostProcessingEnabled(QUALITY_PRESETS.high, true)).toBe(true);
    expect(isPostProcessingEnabled(QUALITY_PRESETS.high, false)).toBe(false);
  });
});

describe('detectAutoQualityPreset battery cap', () => {
  it('clamps tier when battery cap is set', () => {
    resetBatteryQualityCapForTests();
    setBatteryQualityCapForTests('medium');
    expect(detectAutoQualityPreset(1600, 2)).toBe('medium');
    resetBatteryQualityCapForTests();
  });
});

describe('capQualityTierForGpuMemory', () => {
  it('caps ultra to medium on DPR 3x mobile', () => {
    expect(capQualityTierForGpuMemory('ultra', 3)).toBe('medium');
  });

  it('forces low on <=2 GB device memory', () => {
    expect(capQualityTierForGpuMemory('ultra', 1, 2)).toBe('low');
  });
});

describe('getCurrentQualityPreset', () => {
  afterEach(() => {
    clearAllSessionQualityOverrides();
    resetGfxPressureLevel();
    vi.unstubAllGlobals();
  });

  it('matches the saved tier plus the session-forced tier and GPU pressure', () => {
    const localStorage = { getItem: vi.fn(() => 'ultra') };
    vi.stubGlobal('window', {
      innerWidth: 1920,
      devicePixelRatio: 1,
      localStorage,
      visualViewport: null,
    });
    setSessionForcedPreset('high');
    setGfxPressureLevel('memory');

    const preset = getCurrentQualityPreset();

    expect(localStorage.getItem).toHaveBeenCalledWith('volodka_quality_preset');
    expect(preset.id).toBe('high');
    expect(preset.compression).toBe('draco');
    expect(preset.lodBias).toBe(1);
    expect(preset.visualLite).toBe(true);
    expect(preset.proceduralTextureScale).toBe(0.5);
  });

  it('uses the session auto tier when the saved preference is auto', () => {
    vi.stubGlobal('window', {
      innerWidth: 1920,
      devicePixelRatio: 1,
      localStorage: { getItem: vi.fn(() => 'auto') },
      visualViewport: null,
    });
    setSessionAutoResolvedTier('ultra');

    const preset = getCurrentQualityPreset();

    expect(preset.id).toBe('ultra');
    expect(preset.lodBias).toBe(1.25);
  });
});

describe('getEffectiveShadowMapResolution', () => {
  afterEach(() => resetGfxPressureLevel());

  it('uses the explicit session severity when effectsScale crosses the heuristic threshold', () => {
    const mediumMemory = applyGfxPressureToPreset(QUALITY_PRESETS.medium, 'memory');
    expect(mediumMemory.effectsScale).toBeLessThan(0.5);

    setGfxPressureLevel('memory');
    expect(getEffectiveShadowMapResolution(1024, mediumMemory, {
      normal: 1024, memory: 512, critical: 128,
    })).toBe(512);
    expect(getTextureAnisotropy(mediumMemory)).toBe(4);

    setGfxPressureLevel('critical');
    const highCritical = applyGfxPressureToPreset(QUALITY_PRESETS.high, 'critical');
    expect(highCritical.effectsScale).toBeLessThan(0.5);
    expect(highCritical.shadows).toBe(true);
    expect(getEffectiveShadowMapResolution(1024, highCritical, {
      normal: 1024, memory: 512, critical: 128,
    })).toBe(128);
    expect(getTextureAnisotropy(highCritical)).toBe(2);
  });

  it('preserves the authored cap normally and applies memory/critical caps only under pressure', () => {
    expect(getEffectiveShadowMapResolution(2048, QUALITY_PRESETS.ultra, {
      normal: 2048, memory: 512, critical: 128,
    })).toBe(2048);
    expect(getEffectiveShadowMapResolution(
      2048,
      applyGfxPressureToPreset(QUALITY_PRESETS.ultra, 'memory'),
      { normal: 2048, memory: 512, critical: 128 },
    )).toBe(512);
    const ultraCritical = applyGfxPressureToPreset(QUALITY_PRESETS.ultra, 'critical');
    expect(ultraCritical.shadows).toBe(false);
    expect(getEffectiveShadowMapResolution(
      2048,
      ultraCritical,
      { normal: 2048, memory: 512, critical: 128 },
    )).toBe(0);
  });

  it('never creates shadow maps when the preset disables shadows', () => {
    expect(getEffectiveShadowMapResolution(2048, QUALITY_PRESETS.low)).toBe(0);
  });
});

describe('getTextureAnisotropy', () => {
  it('keeps authored tiers crisp and reduces filtering only under active pressure', () => {
    expect(getTextureAnisotropy(QUALITY_PRESETS.low)).toBe(2);
    expect(getTextureAnisotropy(QUALITY_PRESETS.medium)).toBe(4);
    expect(getTextureAnisotropy(QUALITY_PRESETS.high)).toBe(8);
    expect(getTextureAnisotropy(QUALITY_PRESETS.ultra)).toBe(8);
    expect(getTextureAnisotropy(applyGfxPressureToPreset(QUALITY_PRESETS.high, 'memory'))).toBe(4);
    expect(getTextureAnisotropy(applyGfxPressureToPreset(QUALITY_PRESETS.high, 'critical'))).toBe(2);
    expect(getTextureAnisotropy(applyGfxPressureToPreset(QUALITY_PRESETS.ultra, 'critical'))).toBe(2);
  });
});

describe('isRuntimeQualityPressureActive', () => {
  it('distinguishes normal tier settings from a temporary runtime downgrade', () => {
    expect(isRuntimeQualityPressureActive(QUALITY_PRESETS.high)).toBe(false);
    expect(isRuntimeQualityPressureActive(applyGfxPressureToPreset(QUALITY_PRESETS.high, 'memory'))).toBe(true);
    expect(isRuntimeQualityPressureActive(applyGfxPressureToPreset(QUALITY_PRESETS.ultra, 'critical'))).toBe(true);
  });
});

describe('applyGfxPressureToPreset', () => {
  it('keeps lite PostFX on desktop High under critical pressure', () => {
    const degraded = applyGfxPressureToPreset(QUALITY_PRESETS.high, 'critical');
    expect(degraded.postProcessing).toBe(true);
    expect(degraded.shadows).toBe(true);
    expect(degraded.effectsScale).toBeLessThan(QUALITY_PRESETS.high.effectsScale);
    expect(degraded.effectsScale).toBeGreaterThanOrEqual(0.45);
    expect(degraded.visualLite).toBe(true);
    expect(degraded.proceduralTextureScale).toBe(0.25);
    expect(degraded.dpr).toEqual([1, 1]);
  });

  it('selects the lite visual path under High memory pressure', () => {
    const degraded = applyGfxPressureToPreset(QUALITY_PRESETS.high, 'memory');
    expect(degraded.postProcessing).toBe(true);
    expect(degraded.visualLite).toBe(true);
    expect(degraded.effectsScale).toBeLessThan(0.7);
    expect(degraded.proceduralTextureScale).toBe(0.5);
    expect(degraded.dpr).toEqual([1, 1.25]);
  });

  it('disables post-processing under critical pressure on medium', () => {
    const degraded = applyGfxPressureToPreset(QUALITY_PRESETS.medium, 'critical');
    expect(degraded.postProcessing).toBe(false);
    expect(degraded.effectsScale).toBeLessThan(QUALITY_PRESETS.medium.effectsScale);
    expect(degraded.dpr).toEqual([0.9, 0.9]);
  });

  it('reduces effects scale under memory pressure', () => {
    const degraded = applyGfxPressureToPreset(QUALITY_PRESETS.medium, 'memory');
    expect(degraded.postProcessing).toBe(true);
    expect(degraded.effectsScale).toBeCloseTo(QUALITY_PRESETS.medium.effectsScale * 0.75);
  });

  it('forces contact-only on medium + coarse pointer under memory pressure', () => {
    vi.stubGlobal('window', {
      matchMedia: (query: string) => ({
        matches: query.includes('pointer: coarse'),
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    });

    const degraded = applyGfxPressureToPreset(QUALITY_PRESETS.medium, 'memory');
    expect(degraded.postProcessing).toBe(false);
    expect(degraded.shadows).toBe(false);

    vi.unstubAllGlobals();
  });

  it('leaves preset unchanged when pressure is none', () => {
    expect(applyGfxPressureToPreset(QUALITY_PRESETS.high, 'none')).toBe(QUALITY_PRESETS.high);
  });
});

describe('low preset post-processing', () => {
  it('ships with post-processing disabled', () => {
    expect(QUALITY_PRESETS.low.postProcessing).toBe(false);
  });
});
