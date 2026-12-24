export type TerminalAnomalyEvent =
  | 'monitor_wake'
  | 'identity_packet'
  | 'identity_proof'
  | 'future_date'
  | 'dream_entry'
  | 'dream_glitch'
  | 'warning';

export interface TerminalAnomalyCopy {
  ink: string;
  frameColor: string;
  sweepColor: string;
  header: string;
  lines: readonly [string, string, string];
  headline: string;
  footer: string;
}

const TERMINAL_COPY: Record<TerminalAnomalyEvent, TerminalAnomalyCopy> = {
  monitor_wake: {
    ink: '#8de8df',
    frameColor: 'rgba(105, 235, 214, 0.42)',
    sweepColor: '#9dfff0',
    header: 'СИСТЕМА // ПРОБУЖДЕНИЕ',
    lines: ['ПИТАНИЕ: ВКЛЮЧЕНО', 'ИСТОЧНИК: НЕИЗВЕСТЕН', 'ВХОДЯЩЕЕ СООБЩЕНИЕ'],
    headline: 'НЕИЗВЕСТНЫЙ ИСТОЧНИК',
    footer: '> СООБЩЕНИЕ ПОЛУЧЕНО_',
  },
  identity_packet: {
    ink: '#7cebd8',
    frameColor: 'rgba(105, 235, 214, 0.42)',
    sweepColor: '#9dfff0',
    header: 'СИГНАЛ // ВХОДЯЩИЙ ПАКЕТ',
    lines: ['СОВПАДЕНИЕ ЛИЧНОСТИ: 100%', 'ОТПРАВИТЕЛЬ: ВОЛОДЬКА', 'КЛЮЧ ДОСТУПА ПРИНЯТ'],
    headline: 'ЭТО ТВОЁ ИМЯ',
    footer: '> ПАКЕТ ПОЛУЧЕН_',
  },
  identity_proof: {
    ink: '#80d5c5',
    frameColor: 'rgba(105, 235, 214, 0.42)',
    sweepColor: '#9dfff0',
    header: 'СИГНАЛ // ПРОВЕРКА ПОДПИСИ',
    lines: ['ПОДПИСЬ: КРИПТОГРАФИЧЕСКИ ВЕРНА', 'ХЕШ: SHA-256 / СОВПАДЕНИЕ', 'СЕРТИФИКАТ: ДЕЙСТВИТЕЛЕН'],
    headline: 'ПОДПИСЬ ПОДТВЕРЖДЕНА',
    footer: '> ИЗМЕНЕНИЙ НЕ ОБНАРУЖЕНО_',
  },
  future_date: {
    ink: '#91f0dc',
    frameColor: 'rgba(105, 235, 214, 0.42)',
    sweepColor: '#9dfff0',
    header: 'СИГНАЛ // ВХОДЯЩИЙ ПАКЕТ',
    lines: ['ДОСТАВКА: ЗАВТРА', 'ВРЕМЯ: 06:47 / +1 ДЕНЬ', 'ПАКЕТ ПОДПИСАН ЗАВТРА'],
    headline: 'ЭТО ТВОЁ БУДУЩЕЕ',
    footer: '> ПАКЕТ ПОЛУЧЕН_',
  },
  dream_entry: {
    ink: '#72d9c2',
    frameColor: 'rgba(105, 235, 214, 0.42)',
    sweepColor: '#9dfff0',
    header: 'КАМЕРА // СЛЕДУЮЩИЕ 3 СЕК',
    lines: ['ЗАДЕРЖКА: −03 СЕКУНДЫ', 'ВРЕМЯ ЗАПИСИ: 06:47:34', 'КОМНАТА: ЗАПИСАНА'],
    headline: 'ТЫ ЕЩЁ НЕ ЗДЕСЬ',
    footer: '> СОПОСТАВЛЕНИЕ: 03 СЕК_',
  },
  dream_glitch: {
    ink: '#c4a8ff',
    frameColor: 'rgba(183, 145, 255, 0.42)',
    sweepColor: '#c4a8ff',
    header: 'СИГНАЛ // РАСХОЖДЕНИЕ КАДРОВ',
    lines: ['ИЗОБРАЖЕНИЕ: ОБНОВЛЕНО', 'ВРЕМЯ ЧАСОВ: 06:47:35', 'СМЕЩЕНИЕ: +3 СЕК'],
    headline: 'ВРЕМЯ НЕ СОВПАДАЕТ',
    footer: '> КАДР ИЗ БУДУЩЕГО_',
  },
  warning: {
    ink: '#ff7180',
    frameColor: 'rgba(255, 91, 112, 0.46)',
    sweepColor: '#ff7180',
    header: 'СИГНАЛ // ТРЕВОГА',
    lines: ['ИСТОЧНИК: НЕИЗВЕСТЕН', 'МАРШРУТ: ИЗ ЭТОЙ КОМНАТЫ', 'КАМЕРА: ПРЯМОЙ ЭФИР'],
    headline: 'НЕ ОБОРАЧИВАЙСЯ',
    footer: '> ЗА СПИНОЙ ЕСТЬ КТО-ТО_',
  },
};

export function getTerminalAnomalyCopy(event: TerminalAnomalyEvent): TerminalAnomalyCopy {
  return TERMINAL_COPY[event];
}
