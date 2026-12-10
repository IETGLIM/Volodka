# Volodka — opening narrator assets

The opening uses one continuous narrator identity across the 3-minute film and the
gameplay-owned `intro_wakeup` timeline.

## Recording specification

- Russian (ru-RU), one consistent male narrator voice for every file; select it after the local A/B audition.
- Warm low-mid register, lightly textured, close-mic studio sound.
- Natural Russian consonants and vowels; no synthetic announcer cadence.
- Restrained cinematic documentary delivery: intimate on the city/room beats,
  quietly tense on the unknown signal, then decisive on the handoff.
- Preserve sentence punctuation as performance notation. Let ellipses and em
  dashes breathe; do not rush the last clause.
- Dry voice stem only: no music, no ambience, no artificial reverb.
- Export MP3, mono, model-native sample rate. If FFmpeg is available, final mastering may normalize to 48 kHz / 192 kbps. Trim leading/trailing silence to 150 ms or less.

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


## Local production status — 10 December 2026

No game narration MP3s are currently packaged. The earlier HeyGen boot sample
was an audition only and is not a game asset. The game now loads only local
files from this directory; it makes no external TTS/CDN requests.

Use the local production workflow in
[docs/audio/LOCAL_TTS_PRODUCTION.md](../../../../docs/audio/LOCAL_TTS_PRODUCTION.md)
to compare the three bundled Russian Voicy narrator references, generate all
nineteen cues with one selected voice, audition the complete set and publish
the approved MP3 files here.
