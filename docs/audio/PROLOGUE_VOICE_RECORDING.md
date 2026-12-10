# Volodka — voice recording brief
## 65-second sci-fi thriller prologue and first wake-up

**One narrator identity across all nineteen files.** Use a natural Russian male baritone, close and dry, with clear consonants and restrained emotional range. The performance is not a documentary read and not a booming cinema announcer: start with a precise factual statement, then tighten the tension at each reveal. Pause before the impossible date and before the final warning.

### Recording and export
- Language: natural Russian (ru-RU).
- Character: male baritone, warm low-mid register, lightly textured, controlled breath.
- Recording: close studio microphone; dry voice only.
- Pace: short clauses, roughly 120–140 words/minute where the line allows it. Do not stretch a short line to fill the shot.
- Avoid: whispering every line, theatrical growling, synthetic announcer cadence, overacting, excessive bass, room echo, music, reverb, or added sound effects.
- Export: one MP3 per cue, mono, model-native sample rate. Optional final mastering to 48 kHz / 192 kbps.
- Peak target: approximately -3 dBFS; no clipping or heavy limiting. Leading/trailing silence no more than 150 ms.
- The script in `src/engine/audio/prologueNarration.ts` is the single source of truth. Keep the written words exact.

**Suggested voice-design prompt**

> A distinctive Russian male baritone for a cinematic science-fiction thriller. Warm, intimate low-mid register with a subtle natural grain and excellent Russian diction. He sounds thoughtful and experienced, speaking close to the microphone, never like a commercial announcer. Begin with calm factual certainty; let the tension rise through precise pauses and controlled breath. The final warning should be quiet, unmistakable and unsettling, not shouted. Preserve exactly the same vocal identity across every cue.

## Immediate opening cue — boot screen

| File | Script | Acting |
|---|---|---|
| `boot-open.mp3` | Сеть отключилась. Один узел продолжал отвечать. | Start almost immediately. Quiet, factual, one beat of unease at the end. |

## Film cues — thirteen shots, 65 seconds total

| # | File | Script | Acting |
|---:|---|---|---|
| 01 | `film-city.mp3` | В 06:47 город погас. | Firm and brief. No flourish on the time. |
| 02 | `film-window.mp3` | Но в одном окне экран продолжал работать. | Narrow the focus; a small rise on «одном окне». |
| 03 | `film-corridor.mp3` | Володька должен был спать. Он и спал. | Intimate, almost reassuring. |
| 04 | `film-door.mp3` | А его компьютер включился сам. | A short, clean reveal. Leave a little silence after «сам». |
| 05 | `film-desk.mp3` | На экране появилось входящее сообщение. | Matter-of-fact; do not over-explain. |
| 06 | `film-volodka.mp3` | Отправитель: Володька. | Let the name land. |
| 07 | `film-first-signal.mp3` | Подпись совпала. Ключ доступа — тоже. | The first real tension lift; exact and controlled. |
| 08 | `film-repeat-signal.mp3` | Но сообщение было отправлено завтра. | Pause before «завтра»; this is the central twist. |
| 09 | `film-dream.mp3` | Запись с камеры отставала всего на три секунды. | Clear and slightly uncanny. |
| 10 | `film-return.mp3` | На записи Володька уже стоял за собственной спиной. | Quiet alarm. Do not turn it into a scream. |
| 11 | `film-reaction.mp3` | Он ещё не открыл глаза. | A breath of stillness. |
| 12 | `film-final-signal.mp3` | Появились два слова: «Не оборачивайся». | Pause before the quoted warning; lower the voice, do not whisper. |
| 13 | `film-end.mp3` | И тут постучали. Изнутри комнаты. | Two distinct phrases. Leave space for the actual paired knock SFX. |

The film has thirteen authored shots with holds between 4.2 and 5.8 seconds. The film cue start offsets and music duck amounts are defined in the runtime. Do not bake pauses, music or effects into the files.

## Gameplay intro — first wake-up

| Phase | File | Script | Acting |
|---|---|---|---|
| `terminal` | `wake-terminal.mp3` | Стук оборвался. Монитор остался включён. | Close, quiet continuation after the cut. |
| `rise` | `wake-rise.mp3` | Володька открыл глаза. В комнате никого. | Slightly groggy, but spoken by the narrator, not by Volodka. |
| `walking` | `wake-walk.mp3` | На экране ждало новое сообщение. | Direct attention toward the workstation. |
| `monitor` | `wake-monitor.mp3` | «Ты успел». И больше ни слова. | Controlled, unsettling; pause after the quote. |
| `handoff` | `wake-handoff.mp3` | Теперь решаешь ты. | Short, confident handoff. Leave space for player control. |

## Integration notes
- Subtitles use the exact spoken transcript from the cue registry.
- The game mixes the voice with music ducking and existing SFX at runtime.
- Global mute and the existing voice/SFX controls remain authoritative.
- There is no operating-system SpeechSynthesis fallback. Players hear the same packaged recordings.
- The current committed MP3 files still contain the previous script. Regenerate all nineteen with `npm run audio:prologue:generate -- --voice dostoevsky`, listen through the staging player, then publish with `npm run audio:prologue:publish -- --voice dostoevsky`.
