# Volodka — opening narrator assets

The opening uses one continuous narrator identity across the 3-minute film and the
gameplay-owned `intro_wakeup` timeline.

## Recording specification

- Russian (ru-RU), one male baritone voice for every file.
- Warm low-mid register, lightly textured, close-mic studio sound.
- Natural Russian consonants and vowels; no synthetic announcer cadence.
- Restrained cinematic documentary delivery: intimate on the city/room beats,
  quietly tense on the unknown signal, then decisive on the handoff.
- Preserve sentence punctuation as performance notation. Let ellipses and em
  dashes breathe; do not rush the last clause.
- Dry voice stem only: no music, no ambience, no artificial reverb.
- Export MP3, 48 kHz, mono, 192 kbps. No leading/trailing silence longer than 150 ms.

## Required files

All paths are relative to this directory. Names are consumed by
`src/engine/audio/prologueNarration.ts`.

Opening boot cue (starts as soon as the prologue loader appears):
- `boot-open.mp3`

Film, in edit order:
1. `film-city.mp3`
2. `film-window.mp3`
3. `film-corridor.mp3`
4. `film-door.mp3`
5. `film-desk.mp3`
6. `film-volodka.mp3`
7. `film-first-signal.mp3`
8. `film-repeat-signal.mp3`
9. `film-dream.mp3`
10. `film-return.mp3`
11. `film-reaction.mp3`
12. `film-final-signal.mp3`
13. `film-end.mp3`

Gameplay intro:
14. `wake-terminal.mp3`
15. `wake-rise.mp3`
16. `wake-walk.mp3`
17. `wake-monitor.mp3`
18. `wake-handoff.mp3`

There are 19 clips in total (one boot cue, thirteen film cues and five wake-up cues).

The runtime has no browser SpeechSynthesis fallback by design: every player hears
the same recorded performance, independent of OS, browser and installed voices.


## Generated recording status — 2026-12-10

The opening cue “Сначала был только дождь.” has been generated with
**HeyGen Voice — Grigory - Warm & Expressive** (ru-RU).

- Format: MP3, 48 kHz, mono, 192 kbps.
- Delivery settings: speed 0.95, expressiveness boost 0.38, text normalization off.
- Generated duration: 1.94 seconds.
- The runtime tries a packaged local MP3 first, then a hosted fallback for this
  one cue. The generated binary has not yet been committed into this directory.
- The other 18 cues do not yet have recordings. Do not consider voice-over
  production complete until all nineteen local MP3 assets are present and checked.
