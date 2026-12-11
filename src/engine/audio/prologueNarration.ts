/**
 * Authored voice-over script for New Game → prologue film → workstation handoff.
 *
 * One consistent Russian narrator performs every cue. Files are deliberately
 * separate so editorial timing, pauses, music ducking and localisation remain
 * deterministic; there is no platform-dependent SpeechSynthesis fallback.
 */
export const PROLOGUE_NARRATOR_PROFILE = {
  language: 'ru-RU',
  voice: 'Local Qwen3-TTS via Voicy. Audition the public-domain Russian references turgenev, dostoevsky and vekhi; choose one voice for the full recording.',
  direction:
    'Studio-quality close-mic Russian thriller-trailer narration. Short, precise phrases; ' +
    'clear consonants, controlled breath and deliberate silence before each reveal. ' +
    'Never read like a documentary, never explain what the image already shows.',
  delivery:
    'Begin with a hard factual statement. Escalate from calm certainty to contained alarm; ' +
    'give the impossible date and final warning a clean, unmistakable landing.',
  export: 'MP3, mono, model-native sample rate; no music or reverb. Optional mastering to 48 kHz / 192 kbps.',
} as const;

export const PROLOGUE_NARRATION_CUES = {
  boot_open: {
    file: '/audio/narration/prologue/boot-open.mp3',
    transcript: 'Сеть отключилась. Один узел продолжал отвечать.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  film_city: {
    file: '/audio/narration/prologue/film-city.mp3',
    transcript: 'В 06:47 город исчез из сети.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_window: {
    file: '/audio/narration/prologue/film-window.mp3',
    transcript: 'Один экран продолжал светиться.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_corridor: {
    file: '/audio/narration/prologue/film-corridor.mp3',
    transcript: 'На шестом этаже никто не ждал гостей.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_door: {
    file: '/audio/narration/prologue/film-door.mp3',
    transcript: 'Из-под двери потянулся свет.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_desk: {
    file: '/audio/narration/prologue/film-desk.mp3',
    transcript: 'Володька спал прямо за компьютером.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  film_volodka: {
    file: '/audio/narration/prologue/film-volodka.mp3',
    transcript: 'Монитор включился раньше него.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_first_signal: {
    file: '/audio/narration/prologue/film-first-signal.mp3',
    transcript: 'Отправитель: Володька. Подпись совпала.',
    gain: 0.96,
    duckFactor: 0.38,
  },
  film_repeat_signal: {
    file: '/audio/narration/prologue/film-repeat-signal.mp3',
    transcript: 'Время отправки — завтрашнее утро.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  film_dream: {
    file: '/audio/narration/prologue/film-dream.mp3',
    transcript: 'Камера показала следующие три секунды.',
    gain: 0.92,
    duckFactor: 0.40,
  },
  film_return: {
    file: '/audio/narration/prologue/film-return.mp3',
    transcript: 'За его спиной стоял второй Володька.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  film_reaction: {
    file: '/audio/narration/prologue/film-reaction.mp3',
    transcript: 'А настоящий всё ещё спал.',
    gain: 0.92,
    duckFactor: 0.42,
  },
  film_final_signal: {
    file: '/audio/narration/prologue/film-final-signal.mp3',
    transcript: 'На экране вспыхнуло: «Не оборачивайся».',
    gain: 0.96,
    duckFactor: 0.36,
  },
  film_end: {
    file: '/audio/narration/prologue/film-end.mp3',
    transcript: 'И тут постучали. Изнутри комнаты.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  wake_terminal: {
    file: '/audio/narration/prologue/wake-terminal.mp3',
    transcript: 'Стук оборвался. Монитор остался включён.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  wake_rise: {
    file: '/audio/narration/prologue/wake-rise.mp3',
    transcript: 'Володька открыл глаза. В комнате никого.',
    gain: 0.92,
    duckFactor: 0.43,
  },
  wake_walk: {
    file: '/audio/narration/prologue/wake-walk.mp3',
    transcript: 'На экране ждало новое сообщение.',
    gain: 0.94,
    duckFactor: 0.40,
  },
  wake_monitor: {
    file: '/audio/narration/prologue/wake-monitor.mp3',
    transcript: '«Ты успел». И больше ни слова.',
    gain: 0.96,
    duckFactor: 0.36,
  },
  wake_handoff: {
    file: '/audio/narration/prologue/wake-handoff.mp3',
    transcript: 'Теперь решаешь ты.',
    gain: 0.98,
    duckFactor: 0.34,
  },
} as const;

export type PrologueNarrationCueId = keyof typeof PROLOGUE_NARRATION_CUES;

export const PROLOGUE_FILM_NARRATION: readonly (
  | { cueId: PrologueNarrationCueId; startAtMs: number }
  | null
)[] = [
  { cueId: 'film_city', startAtMs: 250 },
  { cueId: 'film_window', startAtMs: 220 },
  { cueId: 'film_corridor', startAtMs: 240 },
  { cueId: 'film_door', startAtMs: 180 },
  null, // The workstation portrait is carried by music and image.
  { cueId: 'film_volodka', startAtMs: 180 },
  { cueId: 'film_first_signal', startAtMs: 180 },
  { cueId: 'film_repeat_signal', startAtMs: 220 },
  { cueId: 'film_dream', startAtMs: 240 },
  { cueId: 'film_return', startAtMs: 220 },
  null, // Let the second-figure reveal breathe without explanatory VO.
  { cueId: 'film_final_signal', startAtMs: 180 },
  { cueId: 'film_end', startAtMs: 180 },
] as const;

/** Only the deliberately authored story beats receive narration. */
export const INTRO_WAKE_NARRATION: Readonly<
  Partial<Record<string, PrologueNarrationCueId>>
> = {
  signal: 'wake_terminal',
  response: 'wake_monitor',
  handoff: 'wake_handoff',
};
