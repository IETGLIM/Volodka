# Volodka — opening narrator assets

The opening uses one consistent Russian narrator across the **180-second,
twenty-five-shot film** and the gameplay-owned **7.8-second, three-beat
workstation handoff**. The text and cue list in
`src/engine/audio/prologueNarration.ts` are the single source of truth.

The film contains eleven recorded voice-over cues and fourteen deliberately
silent visual beats. A silent beat is not a missing MP3; the image, score and
diegetic sound carry that part of the edit.

## Recording specification

- Language: Russian (ru-RU).
- One selected male narrator voice for every cue; select it only after the local A/B audition.
- Warm low-mid register, lightly textured, close-mic studio sound.
- Clear Russian consonants, controlled breath and deliberate pauses before the impossible date and final warning.
- Restrained thriller-trailer delivery. Do not read like a documentary or explain what the image already shows.
- Dry voice stem only: no music, ambience, effects or artificial reverb.
- Export MP3, mono, model-native sample rate. Optional mastering to 48 kHz / 192 kbps.
- Trim leading/trailing silence to 150 ms or less; avoid clipping and heavy limiting.

## Required files

All paths are relative to this directory. The current runtime cue registry
consumes exactly **15 MP3 files**.

Opening boot cue:
- `boot-open.mp3`

Film voice-over, in edit order:
1. `film-city.mp3`
2. `film-window.mp3`
3. `film-corridor.mp3`
4. `film-door.mp3`
5. `film-volodka.mp3`
6. `film-first-signal.mp3`
7. `film-repeat-signal.mp3`
8. `film-dream.mp3`
9. `film-return.mp3`
10. `film-final-signal.mp3`
11. `film-end.mp3`

Voice-over is intentionally limited to these eleven shots:
1, 2, 6, 8, 12, 13, 15, 16, 19, 23 and 24.

The remaining fourteen shots are deliberate visual beats without narration.
They are not missing recordings. The three escalating door knocks occur during
shot 24; shot 25 is a silent aftermath hold.

Gameplay workstation handoff:
- `wake-terminal.mp3` — signal phase
- `wake-monitor.mp3` — response phase
- `wake-handoff.mp3` — player-control handoff

The runtime has no browser SpeechSynthesis fallback: players hear the same
packaged performance independent of operating system, browser or installed
voices. Old `film-desk`, `film-reaction`, `wake-rise` and `wake-walk`
recordings belonged to the retired script and are not part of the current cue
registry.

## Asset status

The MP3s currently present in this directory are legacy recordings from the
previous script; they are not yet approved for the current edit. Regenerate all
15 cues from the current registry, audition the complete staging package, and
publish only after listening. Do not treat a successful file-format check as
a substitute for voice, pronunciation, pacing and transcript review.

Use the local workflow in
[docs/audio/LOCAL_TTS_PRODUCTION.md](../../../../docs/audio/LOCAL_TTS_PRODUCTION.md).
It compares the three bundled public-domain Russian Voicy references
(`turgenev`, `dostoevsky`, `vekhi`), generates a full staging set with one
selected voice, and publishes only a complete package with a matching
manifest. Voicy/Qwen3-TTS runs locally; the game itself does not require the
TTS engine, Python, a GPU, an API key or a network connection.
