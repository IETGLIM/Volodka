/**
 * Authored voice-over script for New Game → prologue film → intro wake.
 *
 * One consistent Russian baritone performs every cue. Files are deliberately
 * separate so editorial timing, pauses, music ducking and localisation remain
 * deterministic; there is no platform-dependent SpeechSynthesis fallback.
 */
export const PROLOGUE_NARRATOR_PROFILE = {
  language: 'ru-RU',
  voice: 'HeyGen Voice — Grigory - Warm & Expressive (ru-RU), male, warm expressive low-mid register',
  direction:
    'Studio-quality close-mic narration. Natural Russian diction, controlled breath, ' +
    'cinematic restraint, specific emotional intention per line. Never announcer-like, ' +
    'never synthetic, never melodramatic. Leave the written pauses intact.',
  delivery:
    'Measured documentary storyteller. Start intimate and observant; deepen into quiet ' +
    'mystery as the signal appears; finish with clear forward momentum.',
  export: 'MP3, 48 kHz, mono, 192 kbps, clean studio recording, no music or reverb',
} as const;

export const PROLOGUE_NARRATION_CUES = {
  boot_open: {
    file: '/audio/narration/prologue/boot-open.mp3',
    transcript: 'Сначала был только дождь.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  film_city: {
    file: '/audio/narration/prologue/film-city.mp3',
    transcript: 'В этом городе утро наступает не по часам. Его приносит дождь — вместе с тем, что ночь не успела смыть.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_window: {
    file: '/audio/narration/prologue/film-window.mp3',
    transcript: 'На шестом этаже горит одно окно. В нём кто-то всё ещё ждёт ответа.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_corridor: {
    file: '/audio/narration/prologue/film-corridor.mp3',
    transcript: 'За этими стенами начинается самое обычное утро. По крайней мере, так кажется.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_door: {
    file: '/audio/narration/prologue/film-door.mp3',
    transcript: 'Комната четырнадцать. За дверью — тишина. И человек, которому ещё только предстоит проснуться.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_desk: {
    file: '/audio/narration/prologue/film-desk.mp3',
    transcript: 'Володька снова уснул за работой. Три монитора продолжают дежурить за него. Кофе давно остыл.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  film_volodka: {
    file: '/audio/narration/prologue/film-volodka.mp3',
    transcript: 'Он привык чинить чужие системы. Своя жизнь держится на честном слове, привычке и ещё одной чашке кофе.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_first_signal: {
    file: '/audio/narration/prologue/film-first-signal.mp3',
    transcript: 'И вдруг — короткий сигнал. Пакет без адреса, без маршрута, без права на существование.',
    gain: 0.96,
    duckFactor: 0.38,
  },
  film_repeat_signal: {
    file: '/audio/narration/prologue/film-repeat-signal.mp3',
    transcript: 'Он повторяется. Кто-то по ту сторону сети знает его имя. И знает, что он здесь.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  film_dream: {
    file: '/audio/narration/prologue/film-dream.mp3',
    transcript: 'Сигнал не исчезает. Он открывает дверь туда, где привычные правила реальности больше не работают.',
    gain: 0.92,
    duckFactor: 0.40,
  },
  film_return: {
    file: '/audio/narration/prologue/film-return.mp3',
    transcript: 'Комната та же. Мониторы те же. Но теперь тишина кажется чужой.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_reaction: {
    file: '/audio/narration/prologue/film-reaction.mp3',
    transcript: 'Даже сквозь сон Володька чувствует: что-то зовёт его по ту сторону экрана.',
    gain: 0.92,
    duckFactor: 0.42,
  },
  film_final_signal: {
    file: '/audio/narration/prologue/film-final-signal.mp3',
    transcript: 'На этот раз сообщение остаётся. Два слова: «Не отвечай». Но оно уже ждёт ответа.',
    gain: 0.96,
    duckFactor: 0.36,
  },
  film_end: {
    file: '/audio/narration/prologue/film-end.mp3',
    transcript: 'Так начинается история Володьки. Не с выбора стать героем — а с момента, когда отступать уже некуда.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  wake_terminal: {
    file: '/audio/narration/prologue/wake-terminal.mp3',
    transcript: 'Сначала — сигнал. Потом — тишина. Володька проснулся.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  wake_rise: {
    file: '/audio/narration/prologue/wake-rise.mp3',
    transcript: 'Голова тяжёлая. Но этот сигнал он уже слышал.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  wake_walk: {
    file: '/audio/narration/prologue/wake-walk.mp3',
    transcript: 'На экране осталось сообщение. Оно ждёт ответа.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  wake_monitor: {
    file: '/audio/narration/prologue/wake-monitor.mp3',
    transcript: 'Не напоминание. Не ошибка. Кто-то ждёт ответа.',
    gain: 0.96,
    duckFactor: 0.36,
  },
  wake_handoff: {
    file: '/audio/narration/prologue/wake-handoff.mp3',
    transcript: 'Дальше — твой ход.',
    gain: 0.98,
    duckFactor: 0.34,
  },
} as const;

export type PrologueNarrationCueId = keyof typeof PROLOGUE_NARRATION_CUES;

/**
 * Temporary hosted fallback for clips that have been generated but are not yet
 * committed under /public. Local packaged assets always take precedence.
 */
export const PROLOGUE_NARRATION_REMOTE_URLS: Partial<
  Record<PrologueNarrationCueId, string>
> = {
  boot_open: 'https://resource2.heygen.ai/text_to_speech/1bc9f795c63d43a99506c84d67e321a8/d7c91f5e68db45c180f555f5e3b8552f/id=181cb323ecc94d6aa77d06ae857d21dd.mp3',
};

export const PROLOGUE_FILM_NARRATION: readonly {
  cueId: PrologueNarrationCueId;
  startAtMs: number;
}[] = [
  { cueId: 'film_city', startAtMs: 620 },
  { cueId: 'film_window', startAtMs: 850 },
  { cueId: 'film_corridor', startAtMs: 520 },
  { cueId: 'film_door', startAtMs: 620 },
  { cueId: 'film_desk', startAtMs: 500 },
  { cueId: 'film_volodka', startAtMs: 650 },
  { cueId: 'film_first_signal', startAtMs: 380 },
  { cueId: 'film_repeat_signal', startAtMs: 620 },
  { cueId: 'film_dream', startAtMs: 500 },
  { cueId: 'film_return', startAtMs: 650 },
  { cueId: 'film_reaction', startAtMs: 520 },
  { cueId: 'film_final_signal', startAtMs: 380 },
  { cueId: 'film_end', startAtMs: 520 },
] as const;

/** Only the deliberately authored story beats receive narration. */
export const INTRO_WAKE_NARRATION: Readonly<
  Partial<Record<string, PrologueNarrationCueId>>
> = {
  terminal: 'wake_terminal',
  rise: 'wake_rise',
  walking: 'wake_walk',
  monitor: 'wake_monitor',
  handoff: 'wake_handoff',
};
