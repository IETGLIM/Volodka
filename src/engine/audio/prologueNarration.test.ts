import { describe, expect, it } from 'vitest';
import {
  INTRO_WAKE_NARRATION,
  PROLOGUE_FILM_NARRATION,
  PROLOGUE_NARRATOR_PROFILE,
  PROLOGUE_NARRATION_CUES,
} from './prologueNarration';

describe('authored prologue narration', () => {
  it('has one ordered narration cue for each of the thirteen film shots', () => {
    expect(PROLOGUE_FILM_NARRATION).toHaveLength(13);
    expect(PROLOGUE_FILM_NARRATION.map(({ cueId }) => cueId)).toEqual([
      'film_city',
      'film_window',
      'film_corridor',
      'film_door',
      'film_desk',
      'film_volodka',
      'film_first_signal',
      'film_repeat_signal',
      'film_dream',
      'film_return',
      'film_reaction',
      'film_final_signal',
      'film_end',
    ]);
  });

  it('keeps all nineteen opening and wake-up cues in one local asset registry', () => {
    const ids = Object.keys(PROLOGUE_NARRATION_CUES);
    expect(ids).toHaveLength(19);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(Object.values(PROLOGUE_NARRATION_CUES).map(({ file }) => file)).size).toBe(19);
    expect(Object.values(PROLOGUE_NARRATION_CUES).every(({ file }) =>
      file.startsWith('/audio/narration/prologue/') && file.endsWith('.mp3'),
    )).toBe(true);
  });

  it('keeps each spoken cue inside the shared, authored cue registry', () => {
    const ids = Object.keys(PROLOGUE_NARRATION_CUES);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { cueId, startAtMs } of PROLOGUE_FILM_NARRATION) {
      expect(PROLOGUE_NARRATION_CUES[cueId].file).toMatch(/^\/audio\/narration\/prologue\/.+\.mp3$/);
      expect(PROLOGUE_NARRATION_CUES[cueId].transcript.length).toBeGreaterThan(20);
      expect(startAtMs).toBeGreaterThanOrEqual(0);
      expect(startAtMs).toBeLessThan(1500);
    }
  });

  it('covers the critical gameplay-owned wake-up beats without platform TTS', () => {
    expect(INTRO_WAKE_NARRATION).toEqual({
      terminal: 'wake_terminal',
      rise: 'wake_rise',
      walking: 'wake_walk',
      monitor: 'wake_monitor',
      handoff: 'wake_handoff',
    });
    expect(PROLOGUE_NARRATOR_PROFILE.language).toBe('ru-RU');
    expect(PROLOGUE_NARRATOR_PROFILE.voice).toContain('Qwen3-TTS');
    expect(PROLOGUE_NARRATOR_PROFILE.voice).not.toContain('HeyGen');
    expect(PROLOGUE_NARRATOR_PROFILE.export).toContain('MP3');
  });
});
