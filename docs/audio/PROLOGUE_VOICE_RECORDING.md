# Volodka — narrator recording brief

## Current cut

The opening is a **180-second, twenty-five-shot thriller film**, followed by a
**7.8-second, three-beat workstation handoff**. One consistent Russian
(ru-RU) narrator performs every spoken cue. The source of truth is
`src/engine/audio/prologueNarration.ts`; the committed MP3s are legacy takes
and must be regenerated and auditioned before the current cut is considered
audio-complete.

The current film has eleven recorded voice-over cues across twenty-five shots.
Fourteen intervening visual beats intentionally carry no narration. The
three escalating door knocks occur during shot 24; shot 25 is left in silence.

The performance should feel like an intimate, controlled thriller trailer:
warm low-mid male register, clear Russian diction, lightly textured close-mic
sound, deliberate breath and silence before the impossible date and final
warning. Avoid documentary cadence, booming announcer delivery, constant
whispering, growling, overacting, music, ambience, reverb and sound effects.

## Recording and export

- Record/synthesize one selected voice for every cue; do not mix narrator identities.
- Keep the words exactly as authored in `prologueNarration.ts`.
- Dry voice stem only. Music ducking and SFX are mixed by the game at runtime.
- Export mono MP3 at the model-native sample rate; optional mastering to 48 kHz / 192 kbps.
- Trim leading/trailing silence to 150 ms or less; avoid clipping and heavy limiting.
- Listen to the full staging player after synthesis. Check names, case endings, punctuation, pronunciation, timing, natural pauses and transcript fidelity.

## Boot cue

| File | Script | Direction |
|---|---|---|
| `boot-open.mp3` | Сеть отключилась. Один узел продолжал отвечать. | Immediate, factual opening; leave restrained unease at the end. |

## Film voice-over

The film has twenty-five shots. Eleven shots carry recorded voice-over;
fourteen are deliberate visual beats without narration. The shot numbers below
are the current edit positions, not the historical cue order:

| Shot | File | Exact script | Direction |
|---:|---|---|---|
| 1 | `film-city.mp3` | В 06:47 город исчез из сети. | Firm and precise; the image owns the blackout. |
| 2 | `film-window.mp3` | Один экран продолжал светиться. | Narrow the focus to the surviving window. |
| 6 | `film-corridor.mp3` | На шестом этаже никто не ждал гостей. | Intimate, controlled tension. |
| 8 | `film-door.mp3` | Из-под двери потянулся свет. | Brief reveal; leave a beat after the last word. |
| 12 | `film-volodka.mp3` | Монитор включился раньше него. | Quiet and precise; do not explain the shot. |
| 13 | `film-first-signal.mp3` | Отправитель: Володька. Подпись совпала. | Let the name land; restrained escalation. |
| 15 | `film-repeat-signal.mp3` | Время отправки — завтрашнее утро. | Pause before «завтрашнее утро»; this is the central twist. |
| 16 | `film-dream.mp3` | Камера показала следующие три секунды. | Clear and uncanny, not theatrical. |
| 19 | `film-return.mp3` | За его спиной стоял второй Володька. | Quiet alarm; let the two-figure image register. |
| 23 | `film-final-signal.mp3` | На экране вспыхнуло: «Не оборачивайся». | Lower the voice; make the warning unmistakable without whispering. |
| 24 | `film-end.mp3` | И тут постучали. Изнутри комнаты. | Two distinct phrases; leave space for the three escalating door knocks. |

Shot 25 is a silent aftermath hold. The knock sound effects, camera response,
hero micro-reaction and monitor-light pulse are mixed at runtime.

The cue start offsets and music duck amounts are authored in the runtime.
Do not bake pauses, music or effects into the MP3 files.

## Gameplay workstation handoff

| Timeline phase | File | Exact script | Direction |
|---|---|---|---|
| `signal` | `wake-terminal.mp3` | Стук оборвался. Монитор остался включён. | Close continuation after the film cut. |
| `response` | `wake-monitor.mp3` | «Ты успел». И больше ни слова. | Let the quoted words land; keep the rest restrained. |
| `handoff` | `wake-handoff.mp3` | Теперь решаешь ты. | Short, confident handoff; leave space for player control. |

## Local production and acceptance

Use the repository's local Voicy + Qwen3-TTS workflow:

1. Run `scripts/setup-voicy.ps1` on the Windows production machine (first setup downloads the local model).
2. Run `npm run audio:prologue:audition` and compare `turgenev`, `dostoevsky` and `vekhi` using the same two lines.
3. Choose one voice for the entire set.
4. Run `npm run audio:prologue:generate -- --voice <selected-voice>`.
5. Listen to every clip in the staging player and verify pronunciation, transcript, pacing and continuity.
6. Publish with `npm run audio:prologue:publish -- --voice <selected-voice>` only after the full 15-file package passes listening review.

Voicy must remain local. The generator deliberately rejects remote TTS
endpoints. A syntactically valid MP3, a green unit test or an automated
transcript comparison cannot replace a human audition.
