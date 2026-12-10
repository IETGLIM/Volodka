# Volodka — voice recording brief
## Opening film and first wake-up

**The performance is one continuous narrator identity.** Generate each numbered cue as
a separate file, but keep the same speaker, microphone character, loudness and
pronunciation throughout. The voice should make the world feel inhabited from the
first moving image, not sound like a trailer announcer.

### Voice design

- Language: natural Russian (ru-RU).
- Character: male baritone, warm low-mid register, lightly textured, calm and grounded.
- Recording: close studio microphone, intimate presence, clear consonants, natural breath.
- Acting: restrained cinematic storyteller. Curious and observant at first; gradually
  more focused and uneasy as the unknown signal appears; quietly decisive at the handoff.
- Pace: approximately 125–140 words per minute. Let punctuation create real pauses.
- Avoid: synthetic announcer cadence, exaggerated drama, theatrical growling, whispering
  every line, excessive bass, room echo, music, sound effects or audible processing.
- Record dry voice only. Do not add soundtrack or ambience; the game mixes those live.

**Suggested voice-design prompt**

> A distinctive Russian male baritone for a narrative role-playing game. Warm, intimate
> low-mid register with a subtle natural grain and excellent Russian diction. He sounds
> like a thoughtful, experienced storyteller speaking close to the microphone, not a
> commercial announcer. Calm and observant, with controlled breath and understated
> emotional intelligence. The mystery should come from restraint and precise pauses,
> not from theatrical menace. Maintain exactly the same vocal identity across every clip.

### Export contract

- One MP3 per cue, mono, model-native sample rate; optional mastering to 48 kHz / 192 kbps with FFmpeg.
- Peak target: approximately -3 dBFS; no clipping or heavy limiting.
- No music, reverb, ambience or sound effects.
- Leading and trailing silence: no more than 150 ms.
- Keep the written words exact. Do not paraphrase, add greetings or improvise extra sentences.
- Export using the exact filenames below. The runtime reads them from
  `src/engine/audio/prologueNarration.ts`.

## Immediate opening cue — boot screen

| File | Target read | Performance direction | Script |
|---|---:|---|---|
| `boot-open.mp3` | 1.5–2 s | Begin almost immediately after New Game; intimate, low and matter-of-fact. | Сначала был только дождь. |

## Film cues — in editorial order

| # | File | Target read | Performance direction | Script |
|---:|---|---:|---|---|
| 01 | `film-city.mp3` | 7–8 s | Quietly observant; let “дождь” and “ночь” settle. | В этом городе утро наступает не по часам. Его приносит дождь — вместе с тем, что ночь не успела смыть. |
| 02 | `film-window.mp3` | 5–6 s | Narrow the focus; a hint of curiosity on “ждёт ответа”. | На шестом этаже горит одно окно. В нём кто-то всё ещё ждёт ответа. |
| 03 | `film-corridor.mp3` | 5–6 s | Ordinary, almost reassuring; turn slightly on “так кажется”. | За этими стенами начинается самое обычное утро. По крайней мере, так кажется. |
| 04 | `film-door.mp3` | 6–7 s | Intimate and still; make “комната четырнадцать” feel specific. | Комната четырнадцать. За дверью — тишина. И человек, которому ещё только предстоит проснуться. |
| 05 | `film-desk.mp3` | 6–7 s | Warm, lightly amused, never mocking. | Володька снова уснул за работой. Три монитора продолжают дежурить за него. Кофе давно остыл. |
| 06 | `film-volodka.mp3` | 7–8 s | Gentle empathy; let the last phrase land without pity. | Он привык чинить чужие системы. Своя жизнь держится на честном слове, привычке и ещё одной чашке кофе. |
| 07 | `film-first-signal.mp3` | 6–7 s | The first genuine change in energy; controlled tension, not a jump scare. | И вдруг — короткий сигнал. Пакет без адреса, без маршрута, без права на существование. |
| 08 | `film-repeat-signal.mp3` | 5–6 s | Lower and more certain; stress “его имя”. | Он повторяется. Кто-то по ту сторону сети знает его имя. И знает, что он здесь. |
| 09 | `film-dream.mp3` | 6–7 s | Slightly more spacious and uncanny; preserve clarity. | Сигнал не исчезает. Он открывает дверь туда, где привычные правила реальности больше не работают. |
| 10 | `film-return.mp3` | 4–5 s | Return to a close, grounded voice; the room now feels wrong. | Комната та же. Мониторы те же. Но теперь тишина кажется чужой. |
| 11 | `film-reaction.mp3` | 5–6 s | A little tenderness and uncertainty; do not overplay the emotion. | Даже сквозь сон Володька чувствует: что-то зовёт его по ту сторону экрана. |
| 12 | `film-final-signal.mp3` | 6–7 s | Precise and restrained; pause very slightly before “Не отвечай”. | На этот раз сообщение остаётся. Два слова: «Не отвечай». Но оно уже ждёт ответа. |
| 13 | `film-end.mp3` | 7–8 s | Quiet resolve; finish with forward momentum, not a slogan. | Так начинается история Володьки. Не с выбора стать героем — а с момента, когда отступать уже некуда. |

The film has thirteen authored shots with holds of 12–16 seconds. The boot cue plays under the loading screen; the film starts immediately after it. Start offsets and
music duck amounts are already defined in the runtime; do not bake pauses into the files.

## Gameplay intro — the first wake-up

These five cues are deliberately shorter. Each belongs to a specific cinematic phase;
leave the unvoiced physical beats to breath, fabric, footsteps, chair and monitor sounds.

| Phase | File | Phase budget | Performance direction | Script |
|---|---|---:|---|---|
| `terminal` | `wake-terminal.mp3` | 3.4 s | Almost a thought; close and quiet, no whisper effect. | Сначала — сигнал. Потом — тишина. Володька проснулся. |
| `rise` | `wake-rise.mp3` | 4.4 s | Slightly groggy, but spoken by the same narrator, not by Volodka. | Голова тяжёлая. Но этот сигнал он уже слышал. |
| `walking` | `wake-walk.mp3` | 3.6 s | Calmly directs attention toward the workstation. | На экране осталось сообщение. Оно ждёт ответа. |
| `monitor` | `wake-monitor.mp3` | 4.0 s | Focused and unsettling; do not compete with the terminal cue. | Не напоминание. Не ошибка. Кто-то ждёт ответа. |
| `handoff` | `wake-handoff.mp3` | 2.6 s | Clear, short, confident. Leave space for player control. | Дальше — твой ход. |

## Integration notes

- The film subtitles use the exact spoken transcript.
- Wake-up narration emits the existing voice-line subtitle events, so the same caption
  treatment is used in the intro.
- The music bus ducks while a clip plays and returns smoothly at the end.
- Global mute and the existing SFX level are honoured.
- There is deliberately no operating-system SpeechSynthesis fallback: every player
  must hear the same recorded performance.


## Local engine and voice selection — 10 December 2026

Use **Voicy with its local Qwen3-TTS engine** as the first production path.
The local server defaults to Qwen3-TTS and exposes an OpenAI-compatible speech
endpoint. It runs without a cloud account or per-request quota after its model
bundle has been downloaded.

Before recording the full script, render the two audition lines from
scripts/prologue-tts.ts --audition with these bundled male Russian voices:

- turgenev — fluent, approximately 118 words/minute.
- dostoevsky — slower, approximately 100 words/minute, with more pauses.
- vekhi — the lowest male reference voice.

All seven bundled Voicy voice references are identified by its project as
LibriVox public-domain recordings. Choose one by listening to the audition;
keep that exact voice for every cue. The local generator stages the nineteen
files separately and publishes them only after a complete package has been
generated and reviewed.

The previous HeyGen boot line was a temporary audition, not a released game
asset. Do not use its hosted URL. The game intentionally loads only packaged
local MP3 assets.
