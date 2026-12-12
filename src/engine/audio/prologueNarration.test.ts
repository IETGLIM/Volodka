import { readdirSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  INTRO_WAKE_NARRATION,
  PROLOGUE_FILM_NARRATION,
  PROLOGUE_NARRATOR_PROFILE,
  PROLOGUE_NARRATION_CUES,
} from './prologueNarration';

describe('authored prologue narration', () => {
  it('maps the eleven recorded voice-over cues across all twenty-five edited shots', () => {
    expect(PROLOGUE_FILM_NARRATION).toHaveLength(25);
    expect(PROLOGUE_FILM_NARRATION.map((cue) => cue?.cueId ?? null)).toEqual([
      'film_city',
      'film_window',
      null,
      null,
      null,
      'film_corridor',
      null,
      'film_door',
      null,
      null,
      null,
      'film_volodka',
      'film_first_signal',
      null,
      'film_repeat_signal',
      'film_dream',
      null,
      null,
      'film_return',
      null,
      null,
      null,
      'film_final_signal',
      'film_end',
      null,
    ]);
  });

  it('keeps only the fifteen cues used by the current film and handoff', () => {
    const ids = Object.keys(PROLOGUE_NARRATION_CUES);
    expect(ids).toHaveLength(15);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(Object.values(PROLOGUE_NARRATION_CUES).map(({ file }) => file)).size).toBe(15);
    expect(Object.values(PROLOGUE_NARRATION_CUES).every(({ file }) =>
      file.startsWith('/audio/narration/prologue/') && file.endsWith('.mp3'),
    )).toBe(true);
  });

  it('has no orphan narration assets outside the authored edit', () => {
    const filmIds = PROLOGUE_FILM_NARRATION
      .map((cue) => cue?.cueId)
      .filter((cueId): cueId is keyof typeof PROLOGUE_NARRATION_CUES => typeof cueId === 'string');
    const handoffIds = Object.values(INTRO_WAKE_NARRATION)
      .filter((cueId): cueId is keyof typeof PROLOGUE_NARRATION_CUES => typeof cueId === 'string');

    expect(new Set(Object.keys(PROLOGUE_NARRATION_CUES))).toEqual(
      new Set(['boot_open', ...filmIds, ...handoffIds]),
    );
  });

  it('ships exactly one MP3 per registered cue, with no stale or missing files', () => {
    const assetDirectory = resolve(process.cwd(), 'public/audio/narration/prologue');
    const registeredFiles = Object.values(PROLOGUE_NARRATION_CUES)
      .map(({ file }) => basename(file))
      .sort();
    const packagedFiles = readdirSync(assetDirectory)
      .filter((file) => file.toLowerCase().endsWith('.mp3'))
      .sort();

    expect(packagedFiles).toEqual(registeredFiles);
  });
  it('keeps each spoken cue inside the shared, authored cue registry', () => {
    const ids = Object.keys(PROLOGUE_NARRATION_CUES);
    expect(new Set(ids).size).toBe(ids.length);
    for (const cue of PROLOGUE_FILM_NARRATION) {
      if (!cue) continue;
      expect(PROLOGUE_NARRATION_CUES[cue.cueId].file).toMatch(/^\/audio\/narration\/prologue\/.+\.mp3$/);
      expect(PROLOGUE_NARRATION_CUES[cue.cueId].transcript.length).toBeGreaterThan(12);
      expect(cue.startAtMs).toBeGreaterThanOrEqual(0);
      expect(cue.startAtMs).toBeLessThan(1500);
    }
  });

  it('covers the workstation signal and handoff beats without platform TTS', () => {
    expect(INTRO_WAKE_NARRATION).toEqual({
      signal: 'wake_terminal',
      response: 'wake_monitor',
      handoff: 'wake_handoff',
    });
    expect(PROLOGUE_NARRATOR_PROFILE.language).toBe('ru-RU');
    expect(PROLOGUE_NARRATOR_PROFILE.voice).toContain('Qwen3-TTS');
    expect(PROLOGUE_NARRATOR_PROFILE.voice).not.toContain('HeyGen');
    expect(PROLOGUE_NARRATOR_PROFILE.export).toContain('MP3');
  });
});
