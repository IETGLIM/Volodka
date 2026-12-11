# Volodka — narrator recording brief

## Current cut

The opening is a **45.4-second, thirteen-shot thriller film**, followed by a
**7.8-second, three-beat workstation handoff**. One consistent Russian
(ru-RU) narrator performs every spoken cue. The source of truth is
`src/engine/audio/prologueNarration.ts`; the committed MP3s are legacy takes
from the previous script and must be regenerated and auditioned before the
current cut is considered audio-complete.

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

The film has thirteen shots. Two shots are deliberate silent visual holds: the
workstation portrait (shot 5) and the second-figure reveal (shot 11). The
remaining eleven shots receive these spoken cues:

| Shot | File | Exact script | Direction |
|---:|---|---|---|
| 1 | `film-city.mp3` | В 06:47 город исчез из сети. | Firm and precise; do not overplay the time. |
| 2 | `film-window.mp3` | Один экран продолжал светиться. | Narrow the focus; let the image carry the mystery. |
| 3 | `film-corridor.mp3` | На шестом этаже никто не ждал гостей. | Intimate, controlled tension. |
| 4 | `film-door.mp3` | Из-под двери потянулся свет. | Brief reveal; leave a beat after the last word. |
| 6 | `film-volodka.mp3` | Монитор включился раньше него. | Quiet, precise; avoid explaining the shot. |
| 7 | `film-first-signal.mp3` | Отправитель: Володька. Подпись совпала. | Let the name land; restrained escalation. |
| 8 | `film-repeat-signal.mp3` | Время отправки — завтрашнее утро. | Pause before «завтрашнее утро»; this is the central twist. |
| 9 | `film-dream.mp3` | Камера показала следующие три секунды. | Clear and uncanny, not theatrical. |
| 10 | `film-return.mp3` | За его спиной стоял второй Володька. | Quiet alarm; do not turn it into a scream. |
| 12 | `film-final-signal.mp3` | На экране вспыхнуло: «Не оборачивайся». | Lower the voice; make the warning unmistakable without whispering. |
| 13 | `film-end.mp3` | И тут постучали. Изнутри комнаты. | Two distinct phrases; leave space for the paired knock SFX. |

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
