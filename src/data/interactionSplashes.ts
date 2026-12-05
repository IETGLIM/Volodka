/* ─── Volodka RPG – Interaction Splash Catalog ───
   Brief 3D cinematic beats (0.8–2.5 s) before dialogue / examine / prop use.
   Wire via splashProfile on trigger zones, npcSplashProfile on NPC defs, or defaults by interactionType.

   Authoring schema for short interaction beats (replaces the former npcCutscenes registry).
   Runtime path: resolveInteractionSplash → splashPresetToTimeline → CinematicTimelineDef.

   Adding a splash for a new interaction:
   1. Pick or add a preset in SPLASH_PRESETS (waypoints are offsets from anchor).
   2. Map zone id / npc id / interactionType in SPLASH_CATALOG below.
   3. Optional: set splashProfile on TriggerZone or npcSplashProfile on NPCDefinition.
   4. Repeat visits skip automatically when an interacted_* / examined_* flag is already set.
*/

import type { CameraWaypointData } from '@/shared/types/camera';
import type { InteractionType } from '@/shared/types/game';

export type InteractionSplashKind =
  | 'npc_orbit'
  | 'prop_push_in'
  | 'examine_close_up'
  | 'door_hold'
  | 'read_focus'
  | 'desk_work';

export interface InteractionSplashPreset {
  id: string;
  kind: InteractionSplashKind;
  /** Total splash duration in milliseconds (0.8–2.5 s recommended) */
  durationMs: number;
  /** Camera path relative to anchor (NPC root or prop world position) */
  waypoints: CameraWaypointData[];
  letterboxStyle?: 'full' | 'thin' | 'none';
  /** Optional overlay title (NPC intros) */
  textOverlay?: string;
  subtitle?: string;
  textAccentColor?: string;
}

/** Shared prop / examine push-in — dolly toward object, brief hold */
export const SPLASH_PROP_PUSH_IN: InteractionSplashPreset = {
  id: 'prop_push_in',
  kind: 'prop_push_in',
  durationMs: 900,
  letterboxStyle: 'thin',
  waypoints: [
    { position: [0.4, 1.6, 2.2], lookAt: [0, 0.75, 0], fov: 52, duration: 0 },
    {
      position: [0.15, 1.15, 1.25],
      lookAt: [0, 0.65, 0],
      fov: 44,
      duration: 0.5,
      controlPoint: [0.25, 1.35, 1.7],
    },
    {
      position: [0.05, 1.0, 0.95],
      lookAt: [0, 0.6, 0],
      fov: 38,
      duration: 0.4,
      controlPoint: [0.1, 1.05, 1.1],
    },
  ],
};

/** Examine close-up — tighter framing on readable surfaces */
export const SPLASH_EXAMINE_CLOSE_UP: InteractionSplashPreset = {
  id: 'examine_close_up',
  kind: 'examine_close_up',
  durationMs: 1200,
  letterboxStyle: 'thin',
  waypoints: [
    { position: [0, 1.5, 2.0], lookAt: [0, 0.8, 0], fov: 48, duration: 0 },
    {
      position: [0, 1.1, 1.15],
      lookAt: [0, 0.7, 0],
      fov: 40,
      duration: 0.75,
      controlPoint: [0, 1.25, 1.5],
    },
    {
      position: [0, 0.95, 0.9],
      lookAt: [0, 0.65, 0],
      fov: 36,
      duration: 0.45,
    },
  ],
};

/** Door / exit hold — brief framing before scene transition */
export const SPLASH_DOOR_HOLD: InteractionSplashPreset = {
  id: 'door_hold',
  kind: 'door_hold',
  durationMs: 1100,
  letterboxStyle: 'thin',
  waypoints: [
    { position: [0, 1.8, 2.5], lookAt: [0, 1.0, 0], fov: 50, duration: 0 },
    {
      position: [0, 1.4, 1.6],
      lookAt: [0, 1.0, 0],
      fov: 42,
      duration: 0.6,
      controlPoint: [0, 1.55, 2.0],
    },
    {
      position: [0, 1.25, 1.2],
      lookAt: [0, 1.0, 0],
      fov: 38,
      duration: 0.5,
    },
  ],
};

/** NPC orbit — snappier approach face from slight angle */
export const SPLASH_NPC_ORBIT: InteractionSplashPreset = {
  id: 'npc_orbit',
  kind: 'npc_orbit',
  durationMs: 1450,
  letterboxStyle: 'thin',
  waypoints: [
    { position: [1.8, 2.0, 3.8], lookAt: [0, 1.35, 0], fov: 52, duration: 0 },
    {
      position: [1.15, 1.6, 2.25],
      lookAt: [0, 1.4, 0],
      fov: 45,
      duration: 0.65,
      controlPoint: [1.45, 1.8, 2.9],
    },
    {
      position: [0.8, 1.42, 1.65],
      lookAt: [0, 1.45, 0],
      fov: 39,
      duration: 0.7,
      controlPoint: [0.95, 1.5, 1.9],
    },
  ],
};

function createNpcSplashPreset(
  presetId: string,
  textOverlay: string,
  subtitle?: string,
  textAccentColor = '#9db3c8',
): InteractionSplashPreset {
  return {
    id: presetId,
    kind: 'npc_orbit',
    durationMs: 1400,
    letterboxStyle: 'thin',
    textOverlay,
    subtitle,
    textAccentColor,
    waypoints: SPLASH_NPC_ORBIT.waypoints,
  };
}

/** [npcId, overlay title, subtitle?, accent?] — builds npc_* presets + NPC_SPLASH_PROFILES */
const NPC_SPLASH_ENTRIES: ReadonlyArray<
  readonly [npcId: string, title: string, subtitle?: string, accent?: string]
> = [
  ['office_alexander', 'Александр', 'Лидер IT-гильдии', '#c65548'],
  ['office_colleague', 'Коллега', 'Офис гильдии', '#8a8a98'],
  ['maria', 'Виктория', 'Тень города', '#9db3c8'],
  ['office_dmitry', 'Дмитрий', 'Старший разработчик', '#6a8a30'],
  ['viktor', 'Виктор', 'Старый хакер', '#9db3c8'],
  ['kira', 'Кира', 'Информаторка', '#8d7fb5'],
  ['boris', 'Борис', 'Поэт завода', '#8a6a30'],
  ['tamara', 'Тамара', 'Библиотекарь', '#c65548'],
  ['grisha', 'Гриша', 'Обитатель крыш', '#9db3c8'],
  ['solnysh', 'Солныш', 'Лучшая подруга', '#ffb8d0'],
  ['lyonya', 'Лёня', 'Обжарщик кофе', '#e2a84b'],
  ['sergey', 'Сергей', 'Сисадмин ночной смены', '#9db3c8'],
  ['lena', 'Лена', 'Тень Сети', '#8d7fb5'],
  ['oleg', 'Олег', 'Охранник гильдии', '#a0a0a0'],
  ['kate', 'Катя', 'Библиотекарь', '#46b96e'],
  ['maxim', 'Максим', 'Сопротивление', '#c65548'],
  ['zeka', 'Жека', 'Заводской хакер', '#808070'],
  ['anya', 'Аня', 'Хакер сопротивления', '#9db3c8'],
  ['fisherman_trofim', 'Трофим', 'Сторож пирса', '#88aa77'],
  ['baba_zina', 'Баба Зина', 'Хранительница «Зари-М»', '#aacc88'],
  ['street_poet', 'Уличный поэт', 'Голос площади', '#aabbcc'],
  ['marat_echo', 'Марат (эхо)', 'Цифровой след', '#46b96e'],
  ['guild_defector', 'Перебежчик', 'Бывший инженер', '#6688aa'],
  ['chk_ru', 'Ру', 'Архитектор ЧК', '#c65548'],
  ['chk_based', 'Басед', 'Хранитель портвейна', '#aa6633'],
  ['chk_smert', 'Смерть', 'Бухгалтер-философ', '#6677aa'],
  ['chk_stalker', 'Сталкер', 'Проводник леса', '#445533'],
  ['chk_elis', 'Элис', 'Бард ЧК', '#bb7799'],
  ['chk_guest_devops', 'Гость (DevOps)', 'ТОЛПА', '#3399bb'],
  ['chk_guest_analyst', 'Гость (Аналитик)', 'ТОЛПА', '#8866bb'],
  ['chk_ritka', 'Ритка', 'Бард пирса', '#8d7fb5'],
  // FIX (3.3, splash coverage audit): expansion NPC stubs
  // (src/data/expansion/expansionNpcStubs.ts) reference npc_* splash presets
  // via their `npcSplashProfile` field, but those presets were never
  // registered here — the audit (resolveInteractionSplash.test.ts) reported
  // 18 unwired NPCs: their first-meeting camera splash silently no-op'd.
  ['victoria', 'Виктория', 'Хранительница ключей', '#8d7fb5'],
  ['informant_seryozha', 'Информант Серёжа', 'Бывший архивист гильдии', '#e2a84b'],
  ['merchant_boris', 'Торговец Борис', 'Печать гильдии купцов', '#b08040'],
  ['captain_garold', 'Капитан Гарольд', 'Городская стража', '#8090a0'],
  ['blacksmith_ignat', 'Кузнец Игнат', 'Мастерская у реки', '#e2a84b'],
  ['dying_old_man', 'Умирающий старик', 'Последние слова', '#907080'],
  ['marina', 'Марина', 'Дом за мостом', '#60b0a0'],
  ['surveillance_contact', 'Контакт из Сети', 'Безымянный голос', '#9db3c8'],
  ['park_old_man', 'Старик на скамье', 'Парк и память', '#90a070'],
  ['dying_poet', 'Умирающий поэт', 'Последний стеллаж', '#b06070'],
  ['poem_recipient_elena', 'Елена', 'Адресат стихов', '#d08090'],
  ['factory_foreman', 'Мастер завода', '«Прогресс-7»', '#a08050'],
  ['rival_poet_max', 'Поэт Макс', 'Соперник с площади', '#c65548'],
  ['old_librarian_fyodor', 'Библиотекарь Фёдор', 'Хранитель подвала', '#80a8b0'],
  ['radio_operator_katya', 'Радист Катя', 'Голос в эфире', '#9db3c8'],
  ['smuggler_grisha', 'Контрабандист Гриша', 'Тайные тропы', '#70a060'],
  ['community_buyer', 'Снабженец Общины', 'Хозяйственник окраин', '#90b080'],
  ['union_supplier', 'Поставщик Союза', 'Запчасти на медикаменты', '#a09860'],
] as const;

export const SPLASH_PRESETS: Record<string, InteractionSplashPreset> = {
  prop_push_in: SPLASH_PROP_PUSH_IN,
  examine_close_up: SPLASH_EXAMINE_CLOSE_UP,
  npc_orbit: SPLASH_NPC_ORBIT,
  door_hold: SPLASH_DOOR_HOLD,

  albert_cafe: {
    id: 'albert_cafe',
    kind: 'npc_orbit',
    durationMs: 1600,
    letterboxStyle: 'thin',
    textOverlay: 'Альберт',
    subtitle: 'Философ в углу',
    textAccentColor: '#e2a84b',
    waypoints: [
      { position: [2, 2.0, 4], lookAt: [0, 1.2, 0], fov: 52, duration: 0 },
      {
        position: [1.2, 1.6, 2.5],
        lookAt: [0, 1.3, 0],
        fov: 46,
        duration: 0.8,
        controlPoint: [1.6, 1.8, 3.2],
      },
      {
        position: [0.9, 1.4, 1.6],
        lookAt: [0, 1.4, 0],
        fov: 40,
        duration: 0.8,
        controlPoint: [1.0, 1.5, 2.0],
      },
    ],
  },

  zarema_kitchen: {
    id: 'zarema_kitchen',
    kind: 'npc_orbit',
    durationMs: 2000,
    letterboxStyle: 'thin',
    textOverlay: 'Зарема',
    subtitle: 'Тёплый свет кухни',
    textAccentColor: '#8d7fb5',
    waypoints: [
      { position: [-2.2, 2.6, 5], lookAt: [0, 1.2, 0], fov: 58, duration: 0 },
      {
        position: [-1.4, 2.0, 3.5],
        lookAt: [0, 1.35, 0],
        fov: 50,
        duration: 0.9,
        controlPoint: [-1.8, 2.3, 4.2],
      },
      {
        position: [0.6, 1.55, 1.9],
        lookAt: [0, 1.45, 0],
        fov: 40,
        duration: 1.1,
        controlPoint: [0, 1.6, 2.6],
      },
    ],
  },

  barista_counter: {
    id: 'barista_counter',
    kind: 'npc_orbit',
    durationMs: 1500,
    letterboxStyle: 'thin',
    textOverlay: 'Бариста',
    subtitle: '«Синяя яма»',
    textAccentColor: '#9db3c8',
    waypoints: [
      { position: [0, 2.2, 3.5], lookAt: [0, 1.25, 0], fov: 50, duration: 0 },
      {
        position: [0.9, 1.7, 2.2],
        lookAt: [0, 1.35, 0],
        fov: 44,
        duration: 0.75,
        controlPoint: [0.5, 1.95, 2.8],
      },
      {
        position: [0.7, 1.5, 1.65],
        lookAt: [0, 1.4, 0],
        fov: 38,
        duration: 0.75,
      },
    ],
  },

  server_fragment: {
    id: 'server_fragment',
    kind: 'prop_push_in',
    durationMs: 1600,
    letterboxStyle: 'thin',
    waypoints: [
      { position: [0.5, 1.7, 2.4], lookAt: [0, 0.55, 0], fov: 50, duration: 0 },
      {
        position: [0.2, 1.25, 1.35],
        lookAt: [0, 0.5, 0],
        fov: 42,
        duration: 0.9,
        controlPoint: [0.35, 1.45, 1.85],
      },
      {
        position: [0.05, 1.05, 1.0],
        lookAt: [0, 0.48, 0],
        fov: 36,
        duration: 0.7,
      },
    ],
  },

  desk_workstation: {
    id: 'desk_workstation',
    kind: 'desk_work',
    durationMs: 1550,
    letterboxStyle: 'thin',
    waypoints: [
      { position: [0.35, 1.65, 2.45], lookAt: [0, 0.9, 0], fov: 50, duration: 0 },
      {
        position: [0.2, 1.35, 1.75],
        lookAt: [0, 0.82, 0],
        fov: 43,
        duration: 0.8,
        controlPoint: [0.28, 1.5, 2.05],
      },
      {
        position: [0.08, 1.25, 1.55],
        lookAt: [0, 0.78, 0],
        fov: 39,
        duration: 0.75,
      },
    ],
  },

  encrypted_scroll: {
    id: 'encrypted_scroll',
    kind: 'read_focus',
    durationMs: 1300,
    letterboxStyle: 'thin',
    waypoints: [
      { position: [0.35, 1.45, 1.9], lookAt: [0, 0.72, 0], fov: 46, duration: 0 },
      {
        position: [0.12, 1.05, 1.05],
        lookAt: [0, 0.68, 0],
        fov: 38,
        duration: 0.8,
        controlPoint: [0.22, 1.2, 1.45],
      },
      {
        position: [0.02, 0.92, 0.82],
        lookAt: [0, 0.64, 0],
        fov: 34,
        duration: 0.5,
      },
    ],
  },

  digital_amulet: {
    id: 'digital_amulet',
    kind: 'prop_push_in',
    durationMs: 1500,
    letterboxStyle: 'thin',
    waypoints: [
      { position: [0.3, 1.55, 2.0], lookAt: [0, 0.85, 0], fov: 48, duration: 0 },
      {
        position: [0.1, 1.15, 1.1],
        lookAt: [0, 0.78, 0],
        fov: 40,
        duration: 0.85,
        controlPoint: [0.2, 1.3, 1.5],
      },
      {
        position: [0, 1.0, 0.88],
        lookAt: [0, 0.75, 0],
        fov: 35,
        duration: 0.65,
      },
    ],
  },

  /* ─── WS18-D — Prop interaction splash flavors (7 new presets)
       Short Russian flavor text shown when the player interacts with
       specific prop types. Reuses existing camera waypoints for visual
       consistency — the differentiation is in the textOverlay/subtitle.
       ─────────────────────────────────────────────────────────── */

  broken_terminal_prop: {
    id: 'broken_terminal_prop',
    kind: 'examine_close_up',
    durationMs: 1300,
    letterboxStyle: 'thin',
    textOverlay: 'Сломанный терминал',
    subtitle: 'Экран мигает последней ошибкой — код 0xDEADBEEF. Системе нечего сказать.',
    textAccentColor: '#c65548',
    waypoints: SPLASH_EXAMINE_CLOSE_UP.waypoints,
  },

  dusty_book: {
    id: 'dusty_book',
    kind: 'read_focus',
    durationMs: 1400,
    letterboxStyle: 'thin',
    textOverlay: 'Пыльная книга',
    subtitle: 'Пыль — это память вещей. Эта помнит слишком много.',
    textAccentColor: '#e2a84b',
    waypoints: [
      { position: [0.35, 1.45, 1.9], lookAt: [0, 0.72, 0], fov: 46, duration: 0 },
      {
        position: [0.12, 1.05, 1.05],
        lookAt: [0, 0.68, 0],
        fov: 38,
        duration: 0.85,
        controlPoint: [0.22, 1.2, 1.45],
      },
      {
        position: [0.02, 0.92, 0.82],
        lookAt: [0, 0.64, 0],
        fov: 34,
        duration: 0.55,
      },
    ],
  },

  rusty_locker: {
    id: 'rusty_locker',
    kind: 'prop_push_in',
    durationMs: 1100,
    letterboxStyle: 'thin',
    textOverlay: 'Ржавый шкафчик',
    subtitle: 'Замок заклинило. Внутри — кто-то ждал, когда его забудут.',
    textAccentColor: '#8a8a98',
    waypoints: SPLASH_PROP_PUSH_IN.waypoints,
  },

  flickering_neon_sign: {
    id: 'flickering_neon_sign',
    kind: 'examine_close_up',
    durationMs: 1600,
    letterboxStyle: 'thin',
    textOverlay: 'Мигающая вывеска',
    subtitle: 'Неон гудит на 50 Гц и пишет имя того, кого уже нет.',
    textAccentColor: '#46b96e',
    waypoints: SPLASH_EXAMINE_CLOSE_UP.waypoints,
  },

  abandoned_mug: {
    id: 'abandoned_mug',
    kind: 'examine_close_up',
    durationMs: 1200,
    letterboxStyle: 'thin',
    textOverlay: 'Забытая кружка',
    subtitle: 'Кофе остыл семь лет назад. Кофейная гуща сложилась в строку.',
    textAccentColor: '#e2a84b',
    waypoints: SPLASH_EXAMINE_CLOSE_UP.waypoints,
  },

  server_screen_log: {
    id: 'server_screen_log',
    kind: 'read_focus',
    durationMs: 1700,
    letterboxStyle: 'thin',
    textOverlay: 'Лог сервера',
    subtitle: 'Бесконечный поток ошибок. На 312-й строке — твоё имя.',
    textAccentColor: '#9db3c8',
    waypoints: [
      { position: [0.3, 1.5, 1.95], lookAt: [0, 0.85, 0], fov: 50, duration: 0 },
      {
        position: [0.1, 1.15, 1.1],
        lookAt: [0, 0.78, 0],
        fov: 38,
        duration: 0.9,
        controlPoint: [0.18, 1.3, 1.5],
      },
      {
        position: [0, 1.0, 0.85],
        lookAt: [0, 0.72, 0],
        fov: 32,
        duration: 0.8,
      },
    ],
  },

  wet_graffiti: {
    id: 'wet_graffiti',
    kind: 'examine_close_up',
    durationMs: 1400,
    letterboxStyle: 'thin',
    textOverlay: 'Мокрое граффити',
    subtitle: 'Краска ещё не высохла. Кто-то был здесь минуту назад. Или семнадцать лет.',
    textAccentColor: '#8d7fb5',
    waypoints: SPLASH_EXAMINE_CLOSE_UP.waypoints,
  },
};

/** Default preset by interaction verb when no explicit catalog entry exists */
export const SPLASH_BY_INTERACTION_TYPE: Record<InteractionType, string> = {
  examine: 'examine_close_up',
  read: 'encrypted_scroll',
  talk: 'npc_orbit',
  open: 'door_hold',
  take: 'prop_push_in',
  hack: 'prop_push_in',
  use: 'examine_close_up',
  push: 'prop_push_in',
  default: 'examine_close_up',
};

/** Per trigger-zone overrides (zones with propModelId and key story beats) */
export const ZONE_SPLASH_PROFILES: Record<string, string> = {
  room_desk: 'desk_workstation',
  office_server_room: 'server_fragment',
  factory_vault_neutral_fragment: 'digital_amulet',
  library_poetry_stash: 'encrypted_scroll',
  basement_server_rack: 'server_fragment',
};

/** Per-NPC splash templates — custom beats + generated npc_* presets */
export const NPC_SPLASH_PROFILES: Record<string, string> = {
  albert: 'albert_cafe',
  zarema: 'zarema_kitchen',
  cafe_barista: 'barista_counter',
};

for (const [npcId, title, subtitle, accent] of NPC_SPLASH_ENTRIES) {
  const presetId = `npc_${npcId}`;
  SPLASH_PRESETS[presetId] = createNpcSplashPreset(presetId, title, subtitle, accent);
  NPC_SPLASH_PROFILES[npcId] = presetId;
}

export function getSplashPreset(profileId: string): InteractionSplashPreset | undefined {
  return SPLASH_PRESETS[profileId];
}

export function getNpcSplashProfileId(npcId: string): string | undefined {
  return NPC_SPLASH_PROFILES[npcId];
}
