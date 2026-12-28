import { describe, expect, it } from 'vitest';
import { getTerminalAnomalyCopy } from './terminalAnomalyCopy';
import {
  getSurveillanceRecordLightOpacity,
  getSurveillanceScanlineY,
  isPrologueSurveillanceFeedEvent,
} from './prologueSurveillanceFeed';

describe('getTerminalAnomalyCopy', () => {
  it('switches the two time-anomaly beats to a rendered surveillance scene', () => {
    expect(isPrologueSurveillanceFeedEvent('dream_entry')).toBe(true);
    expect(isPrologueSurveillanceFeedEvent('dream_glitch')).toBe(true);
    expect(isPrologueSurveillanceFeedEvent('monitor_wake')).toBe(false);
    expect(isPrologueSurveillanceFeedEvent('warning')).toBe(false);
  });

  it('animates the CCTV scan within the visible camera image', () => {
    expect(getSurveillanceScanlineY(0)).toBe(48);
    expect(getSurveillanceScanlineY(1.6)).toBeCloseTo(121, 10);
    expect(getSurveillanceScanlineY(3.2)).toBe(48);
    expect(getSurveillanceScanlineY(-1)).toBeGreaterThanOrEqual(48);
    expect(getSurveillanceScanlineY(-1)).toBeLessThanOrEqual(194);
  });

  it('keeps the record indicator softly pulsing without disappearing', () => {
    for (const phase of [0, 0.2, 0.8, 1.6, 3.2, 9.7]) {
      const opacity = getSurveillanceRecordLightOpacity(phase);
      expect(opacity).toBeGreaterThanOrEqual(0.55);
      expect(opacity).toBeLessThanOrEqual(0.9);
    }
  });

  it('puts the first signal on the actual monitor, not only in the subtitle', () => {
    const copy = getTerminalAnomalyCopy('monitor_wake');
    expect(copy.header).toContain('ПРОБУЖДЕНИЕ');
    expect(copy.lines[0]).toBe('ПИТАНИЕ: ВКЛЮЧЕНО');
    expect(copy.headline).toBe('НЕИЗВЕСТНЫЙ ИСТОЧНИК');
  });

  it('makes the future-feed beat readable as a distinct three-second anomaly', () => {
    const copy = getTerminalAnomalyCopy('dream_entry');
    expect(copy.lines[0]).toBe('ЗАДЕРЖКА: −03 СЕКУНДЫ');
    expect(copy.headline).toBe('ТЫ ЕЩЁ НЕ ЗДЕСЬ');
  });

  it('changes the monitor scan-line palette for the frame glitch', () => {
    const copy = getTerminalAnomalyCopy('dream_glitch');
    expect(copy.ink).toBe('#c4a8ff');
    expect(copy.lines[2]).toBe('СМЕЩЕНИЕ: +3 СЕК');
  });

  it('keeps the warning as the only red alarm state', () => {
    const copy = getTerminalAnomalyCopy('warning');
    expect(copy.ink).toBe('#ff7180');
    expect(copy.headline).toBe('НЕ ОБОРАЧИВАЙСЯ');
  });
});
