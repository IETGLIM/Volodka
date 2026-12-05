/* ─── Volodka RPG – Cutscene Data ───
   Cutscenes that trigger between acts.
   Each cutscene defines camera waypoints, text overlay, and trigger conditions.
   Сцены между актами — кинематографические переходы.

   Authoring schema only — convert to CinematicTimelineDef via
   `cutsceneDefToTimeline` (`@/engine/cinematic/cutsceneToTimeline`) for the
   canonical runtime timeline descriptor (same shape as interaction splashes).
*/

import type { CameraWaypointData } from '@/engine/events';
import type { SceneId } from '@/shared/types/game';

export type CutsceneWaypointSpace = 'world' | 'spawn_offset';

/* ─── Cutscene definition ─── */
export interface CutsceneDef {
  id: string;
  /** Displayed text overlay (Russian) during the hold phase */
  textOverlay: string;
  /** Subtitle / secondary text below main overlay */
  subtitle?: string;
  /** Camera waypoints — world coords or spawn-relative offsets (see waypointSpace). */
  waypoints: CameraWaypointData[];
  /** Scene whose defaultSpawn anchors spawn_offset waypoints. */
  anchorSceneId?: SceneId;
  /** When spawn_offset, waypoints are added to anchorSceneId defaultSpawn. */
  waypointSpace?: CutsceneWaypointSpace;
  /** Story node that triggers this cutscene */
  triggerStoryNode: string;
  /** Alternative: flag that triggers this cutscene */
  triggerFlag?: string;
  /** Минимальная длительность показа текста (мс). Рантайм-показ управляется
   *  таймлайном (текст живёт весь остаток пролёта камеры, гаснет по
   *  cutscene:overlay_end); поле задаёт нижнюю границу fallback-оценки
   *  (estimateCutsceneDisplayDurationMs) и страховочные таймеры.
   *  Инвариант данных: textDurationMs ≥ Σ длительностей waypoints. */
  textDurationMs: number;
  /** Color tint for the text overlay */
  textAccentColor: string;
  /** Cutscene type — affects visual presentation */
  type?: 'act_transition' | 'character_intro' | 'story_moment' | 'revelation';
  /** Whether this cutscene can only play once (default: true for character intros and act transitions) */
  oneShot?: boolean;
  /** Letterbox bar style */
  letterboxStyle?: 'full' | 'thin' | 'none';
  /** Whether to show ember particles during the cutscene */
  showEmbers?: boolean;
  /** Glitch intensity during cutscene (0-1) */
  glitchIntensity?: number;
}

/* ══════════════════════════════════════════════════════════════
   CUTSCENE DEFINITIONS
   ══════════════════════════════════════════════════════════════ */

export const CUTSCENES: Record<string, CutsceneDef> = {
  /* ── ACT I OPENING — Prologue title card ──
     Triggered when reaching the 'start' node for the first time.
     Shows a dramatic "АКТ I" title card before the story begins. */
  act1_prologue: {
    id: 'act1_prologue',
    textOverlay: 'АКТ I',
    subtitle: 'Пробуждение',
    triggerStoryNode: 'start',
    anchorSceneId: 'volodka_room',
    waypointSpace: 'spawn_offset',
    textDurationMs: 6000,
    textAccentColor: '#46b96e', // green — monitor glow
    type: 'act_transition',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: true,
    glitchIntensity: 0.3,
    waypoints: [
      {
        position: [0, 1.19, -4.2],
        lookAt: [0, 0.99, -4.5],
        fov: 35,
        duration: 0,
      },
      {
        position: [0.5, 1.49, -3.5],
        lookAt: [0, 0.99, -4.0],
        fov: 45,
        duration: 2.5,
        controlPoint: [0.2, 1.29, -3.8],
      },
      {
        position: [0, 1.99, -2.0],
        lookAt: [0, 0.49, -4.0],
        fov: 55,
        duration: 2.0,
        controlPoint: [0.3, 1.79, -2.5],
      },
      {
        position: [0, 2.49, 0],
        lookAt: [0, 0.99, -3.0],
        fov: 60,
        duration: 1.5,
        controlPoint: [0, 2.19, -1.5],
      },
    ],
  },

  /* ── ACT I — Morning-to-evening passage
     Returns to Volodka's room, then lets the camera travel from the lived-in
     interior toward the real window opening. The world clock is advanced by
     the story node before this beat, so the city backdrop and NPC schedules
     already agree with the evening that the narration describes. */
  act1_evening_transition: {
    id: 'act1_evening_transition',
    textOverlay: 'Город меняет лицо',
    subtitle: 'Пока ты разбирал утренние следы, день растворился в окнах. Теперь город живёт по ночному времени.',
    triggerStoryNode: 'evening_transition',
    anchorSceneId: 'volodka_room',
    waypointSpace: 'spawn_offset',
    textDurationMs: 7200,
    textAccentColor: '#9db3c8',
    type: 'act_transition',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: false,
    glitchIntensity: 0.02,
    waypoints: [
      {
        position: [-1.8, 2.3, 1.4],
        lookAt: [0, 1.4, 0.2],
        fov: 52,
        duration: 0,
      },
      {
        position: [0.2, 2.1, -0.2],
        lookAt: [2.4, 1.5, -4.4],
        fov: 46,
        duration: 3.2,
        controlPoint: [-0.2, 2.5, -0.5],
      },
      {
        position: [1.8, 1.7, -1.1],
        lookAt: [3.0, 1.5, -4.4],
        fov: 40,
        duration: 2.0,
        controlPoint: [1.3, 1.9, -0.7],
      },
      {
        position: [2.2, 1.9, -2.0],
        lookAt: [4.8, 1.5, -4.4],
        fov: 48,
        duration: 2.0,
        controlPoint: [2.2, 2.0, -1.7],
      },
    ],
  },

  act1_corridor_solnysh: {
    id: 'act1_corridor_solnysh',
    textOverlay: 'Алина · Солныш',
    subtitle: '«Доброе утро, Володька. Ты опять не спал?»',
    triggerStoryNode: 'corridor_door',
    anchorSceneId: 'volodka_corridor',
    waypointSpace: 'spawn_offset',
    textDurationMs: 5500,
    textAccentColor: '#ffb8d0',
    type: 'character_intro',
    oneShot: true,
    letterboxStyle: 'thin',
    showEmbers: false,
    glitchIntensity: 0,
    waypoints: [
      {
        position: [0, 1.69, -0.5],
        lookAt: [0, 1.09, -3.0],
        fov: 52,
        duration: 0,
      },
      {
        position: [0.8, 1.49, -2.2],
        lookAt: [0.4, 1.14, -3.5],
        fov: 44,
        duration: 2.2,
        controlPoint: [0.5, 1.59, -1.5],
      },
      {
        position: [0.2, 1.34, -3.0],
        lookAt: [0.5, 1.19, -3.8],
        fov: 38,
        duration: 1.8,
        controlPoint: [0.35, 1.39, -2.6],
      },
      {
        position: [0, 1.79, -1.8],
        lookAt: [0, 0.99, -4.5],
        fov: 50,
        duration: 1.5,
        controlPoint: [0.1, 1.49, -3.0],
      },
    ],
  },

  solnysh_roof_toast: {
    id: 'solnysh_roof_toast',
    textOverlay: 'Алина',
    subtitle: '«Спасибо, что ты есть, солнце!»',
    triggerStoryNode: 'solnysh_roof_arrival',
    textDurationMs: 6000,
    textAccentColor: '#ffd0a8',
    type: 'story_moment',
    oneShot: true,
    letterboxStyle: 'thin',
    showEmbers: false,
    glitchIntensity: 0,
    waypoints: [
      {
        position: [0, 2.2, 6],
        lookAt: [0, 1.2, 0],
        fov: 55,
        duration: 0,
      },
      {
        position: [1.2, 1.8, 3],
        lookAt: [0.3, 1.3, -1],
        fov: 42,
        duration: 2.5,
        controlPoint: [0.6, 2.0, 1.5],
      },
      {
        position: [0.4, 1.5, 1.5],
        lookAt: [0, 1.25, -2],
        fov: 38,
        duration: 2.0,
        controlPoint: [0.5, 1.6, 0.5],
      },
      {
        position: [0, 2.0, 4],
        lookAt: [0, 1.0, -4],
        fov: 50,
        duration: 1.5,
        controlPoint: [0.2, 1.7, 1.0],
      },
    ],
  },

  /* ── ZAREMA FIRST ENCOUNTER ──
     Triggered when reaching the kitchen_table node for the first time.
     Warm, intimate camera movement — Zarema caring for Volodka. */
  zarema_first_meeting: {
    id: 'zarema_first_meeting',
    textOverlay: 'Зарема',
    subtitle: '«Садись. Я налью тебе суп.»',
    triggerStoryNode: 'kitchen_table',
    textDurationMs: 5000,
    textAccentColor: '#e2a84b', // warm amber
    type: 'character_intro',
    oneShot: true,
    letterboxStyle: 'thin',
    showEmbers: false,
    glitchIntensity: 0,
    waypoints: [
      // Start: Doorway — seeing the kitchen for the first time
      {
        position: [0, 1.8, 3],
        lookAt: [0, 1.0, 0],
        fov: 55,
        duration: 0,
      },
      // Move closer — warm light
      {
        position: [1.0, 1.5, 1.5],
        lookAt: [0, 1.2, -0.5],
        fov: 45,
        duration: 2.0,
        controlPoint: [0.5, 1.6, 2.2],
      },
      // Close-up on the tea
      {
        position: [0.5, 1.2, 0.3],
        lookAt: [0, 1.0, -0.3],
        fov: 38,
        duration: 1.5,
        controlPoint: [0.7, 1.3, 0.8],
      },
      // Settle back for dialogue
      {
        position: [0, 2.0, 2.5],
        lookAt: [0, 1.0, 0],
        fov: 50,
        duration: 1.5,
        controlPoint: [0.2, 1.6, 1.5],
      },
    ],
  },

  /* ── VICTORIA FIRST ENCOUNTER ──
     Triggered when reaching the maria_curious node.
     Mysterious, unsettling — she emerges from the shadows. */
  victoria_first_encounter: {
    id: 'victoria_first_encounter',
    textOverlay: 'Виктория',
    subtitle: '«Я видела твой код в архивах.»',
    triggerStoryNode: 'maria_curious',
    textDurationMs: 5500,
    textAccentColor: '#8d7fb5', // purple — mysterious
    type: 'character_intro',
    oneShot: true,
    letterboxStyle: 'thin',
    showEmbers: true,
    glitchIntensity: 0.2,
    waypoints: [
      // Start: Looking at the alley from a distance
      {
        position: [4, 2, 8],
        lookAt: [0, 1.0, 0],
        fov: 55,
        duration: 0,
      },
      // Slow approach — unease
      {
        position: [2, 1.8, 5],
        lookAt: [0, 1.2, 0],
        fov: 50,
        duration: 2.0,
        controlPoint: [3, 1.9, 6.5],
      },
      // Push into the shadow — she's there
      {
        position: [-0.5, 1.5, 2.5],
        lookAt: [0, 1.3, 0],
        fov: 42,
        duration: 2.0,
        controlPoint: [0.5, 1.6, 3.5],
      },
      // Close — the chip in her hand
      {
        position: [0.3, 1.2, 1.2],
        lookAt: [0, 1.4, 0],
        fov: 38,
        duration: 1.5,
        controlPoint: [0, 1.3, 1.8],
      },
    ],
  },

  /* ── POEM REVELATION ──
     Triggered when reaching fix_success — the moment the poem is discovered in the code.
     Triumphant, transcendent — code becomes poetry. */
  poem_revelation: {
    id: 'poem_revelation',
    textOverlay: 'Стихи в коде...',
    subtitle: '«Не код. Стихи. Настоящие, живые стихи.»',
    triggerStoryNode: 'fix_success',
    textDurationMs: 6000,
    textAccentColor: '#57a874', // emerald — revelation
    type: 'revelation',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: true,
    glitchIntensity: 0.5,
    waypoints: [
      // Start: Close on the terminal screen
      {
        position: [0, 1.3, -1.5],
        lookAt: [0, 1.0, -2.5],
        fov: 40,
        duration: 0,
      },
      // Pull back slowly — processing what you see
      {
        position: [0, 1.8, -0.5],
        lookAt: [0, 1.0, -2.0],
        fov: 50,
        duration: 2.5,
        controlPoint: [0, 1.5, -1.0],
      },
      // Rise — the realization dawns
      {
        position: [0, 3.0, 1],
        lookAt: [0, 1.0, -1.5],
        fov: 55,
        duration: 2.0,
        controlPoint: [0, 2.4, 0],
      },
      // Push back to normal view
      {
        position: [0, 2.5, 3],
        lookAt: [0, 1.0, 0],
        fov: 60,
        duration: 1.5,
        controlPoint: [0, 2.7, 2],
      },
    ],
  },

  /* ── Act 1 → Act 2: The Network Awakens ──
     Triggered when reaching act2_transition node.
     Camera sweeps over the city at night, pulling into the underground. */
  act1_to_act2: {
    id: 'act1_to_act2',
    textOverlay: 'Сеть пробуждается...',
    subtitle: 'Под поверхностью города пульсирует что-то иное',
    triggerStoryNode: 'act2_transition',
    textDurationMs: 6500,
    textAccentColor: '#9db3c8', // cyan (hex — var() не парсится THREE.Color/canvas)
    type: 'act_transition',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: true,
    glitchIntensity: 0.4,
    waypoints: [
      // Start: High overview of the city
      {
        position: [0, 12, 20],
        lookAt: [0, 2, 0],
        fov: 60,
        duration: 0, // Start point
      },
      // Sweep down toward street level
      {
        position: [5, 8, 12],
        lookAt: [0, 1, 0],
        fov: 55,
        duration: 2.5,
        controlPoint: [2, 10, 16],
      },
      // Move through neon-lit alley
      {
        position: [-3, 3, 5],
        lookAt: [0, 1.5, -2],
        fov: 50,
        duration: 2.0,
        controlPoint: [1, 5, 8],
      },
      // Push into the underground entrance
      {
        position: [0, 1.5, -1],
        lookAt: [0, 0.5, -3],
        fov: 45,
        duration: 2.0,
        controlPoint: [-1, 2, 2],
      },
    ],
  },

  /* ── Act 2 → Act 3: Shadows Gather ──
     Triggered when reaching act3_transition node.
     Camera descends into darkness, Zarema's arrest looms. */
  act2_to_act3: {
    id: 'act2_to_act3',
    textOverlay: 'Тени сгущаются...',
    subtitle: 'Гильдия закрывает кольцо',
    triggerStoryNode: 'act3_transition',
    textDurationMs: 6500,
    textAccentColor: '#8d7fb5', // violet
    type: 'act_transition',
    oneShot: true,
    letterboxStyle: 'full',
    glitchIntensity: 0.25,
    waypoints: [
      // Start: Medium shot of the safehouse
      {
        position: [-2, 4, 8],
        lookAt: [0, 1.5, 0],
        fov: 55,
        duration: 0,
      },
      // Pull back — unease, the walls closing in
      {
        position: [4, 6, 14],
        lookAt: [0, 2, 0],
        fov: 60,
        duration: 2.5,
        controlPoint: [1, 5, 11],
      },
      // Sweep to a darker corner — shadows deepen
      {
        position: [-6, 3, 10],
        lookAt: [0, 1, 2],
        fov: 50,
        duration: 2.0,
        controlPoint: [-2, 4.5, 12],
      },
      // Push into darkness
      {
        position: [-2, 1.5, 4],
        lookAt: [0, 1, 0],
        fov: 40,
        duration: 2.0,
        controlPoint: [-4, 2, 7],
      },
    ],
  },

  /* ── Act 3 → Act 4: Revolution Begins ──
     Triggered when reaching act4_transition node.
     Camera rises from below, looking up at the Guild tower. */
  act3_to_act4: {
    id: 'act3_to_act4',
    textOverlay: 'Революция начинается...',
    subtitle: 'Время выбирать сторону',
    triggerStoryNode: 'act4_transition',
    textDurationMs: 6500,
    textAccentColor: '#e2a84b', // orange
    type: 'act_transition',
    oneShot: true,
    letterboxStyle: 'full',
    glitchIntensity: 0.2,
    waypoints: [
      // Start: Low angle, looking up
      {
        position: [0, 1, 6],
        lookAt: [0, 8, 0],
        fov: 70,
        duration: 0,
      },
      // Rise up — the scale of the conflict
      {
        position: [3, 6, 10],
        lookAt: [0, 10, 0],
        fov: 60,
        duration: 2.5,
        controlPoint: [1, 3, 8],
      },
      // Sweeping wide — the city divides
      {
        position: [-5, 8, 15],
        lookAt: [0, 5, 0],
        fov: 55,
        duration: 2.0,
        controlPoint: [-1, 7, 12],
      },
      // Push forward into action
      {
        position: [0, 3, 3],
        lookAt: [0, 2, 0],
        fov: 50,
        duration: 2.0,
        controlPoint: [-2, 5, 9],
      },
    ],
  },

  /* ── Act 4 → Act 5: Finale ──
     Triggered when reaching the final act after act4_final_choice.
     Camera drifts upward into light — resolution. */
  act4_to_act5: {
    id: 'act4_to_act5',
    textOverlay: 'Финал...',
    subtitle: 'Каждое слово вело сюда',
    triggerStoryNode: 'act4_final_choice',
    textDurationMs: 8000,
    textAccentColor: '#e2a84b', // amber/gold
    type: 'act_transition',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: true,
    waypoints: [
      // Start: Close and personal
      {
        position: [0, 2, 4],
        lookAt: [0, 1.5, 0],
        fov: 45,
        duration: 0,
      },
      // Slowly pull back — reflection
      {
        position: [2, 4, 8],
        lookAt: [0, 2, 0],
        fov: 50,
        duration: 3.0,
        controlPoint: [1, 3, 6],
      },
      // Rise — transcendence
      {
        position: [0, 10, 14],
        lookAt: [0, 3, 0],
        fov: 60,
        duration: 2.5,
        controlPoint: [1, 7, 11],
      },
      // Final: wide and luminous
      {
        position: [0, 14, 20],
        lookAt: [0, 2, 0],
        fov: 55,
        duration: 2.5,
        controlPoint: [0, 12, 17],
      },
    ],
  },

  /* ── Act 5 → Act 6: Shadows Return ──
     Triggered when reaching act5_ending_epilogue — the epilogue bridge.
     Camera drifts through rain-soaked streets, unease building. */
  act5_to_act6: {
    id: 'act5_to_act6',
    textOverlay: 'Тени возвращаются...',
    subtitle: 'За примирением последует расплата',
    triggerStoryNode: 'act5_ending_epilogue',
    textDurationMs: 6000,
    textAccentColor: '#9db3c8', // indigo — foreboding
    type: 'act_transition',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: false,
    glitchIntensity: 0.15,
    waypoints: [
      // Start: Quiet rooftop at dusk
      {
        position: [0, 3, 4],
        lookAt: [0, 1.5, 0],
        fov: 50,
        duration: 0,
      },
      // Slow drift down — the city feels uneasy
      {
        position: [2, 2, 2],
        lookAt: [0, 1, -2],
        fov: 55,
        duration: 2.0,
        controlPoint: [1, 2.5, 3],
      },
      // Street level — neon flickers, a figure in the distance
      {
        position: [-1, 1.5, -2],
        lookAt: [3, 1.2, -6],
        fov: 45,
        duration: 2.0,
        controlPoint: [0.5, 1.4, -4],
      },
      // Into the factory district — darkness ahead
      {
        position: [0, 1.8, -6],
        lookAt: [0, 1, -10],
        fov: 40,
        duration: 2.0,
        controlPoint: [0, 1.6, -8],
      },
    ],
  },

  /* ── Act 6 → Act 7: The Final Light ──
     Triggered when reaching act6_final_confrontation — the rooftop showdown ends.
     Camera rises from the factory rooftop into dawn light. */
  act6_to_act7: {
    id: 'act6_to_act7',
    textOverlay: 'Рассвет...',
    subtitle: 'Последний акт начинается',
    triggerStoryNode: 'act6_final_confrontation',
    textDurationMs: 5500,
    textAccentColor: '#e2a84b', // gold — resolution
    type: 'act_transition',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: true,
    glitchIntensity: 0.1,
    waypoints: [
      // Start: Rooftop after the showdown
      {
        position: [0, 2, 3],
        lookAt: [0, 1.5, 0],
        fov: 50,
        duration: 0,
      },
      // Rise — the city stretches below
      {
        position: [0, 5, 6],
        lookAt: [0, 2, 0],
        fov: 55,
        duration: 2.0,
        controlPoint: [0, 3.5, 4.5],
      },
      // Pan toward the horizon — first light
      {
        position: [3, 7, 10],
        lookAt: [0, 4, -5],
        fov: 60,
        duration: 2.0,
        controlPoint: [1.5, 6, 7.5],
      },
      // Settle — looking toward the guild, the future
      {
        position: [0, 4, 8],
        lookAt: [0, 2, 0],
        fov: 50,
        duration: 1.5,
        controlPoint: [1.5, 5.5, 9],
      },
    ],
  },

  /* ── Poem Virus Revelation ──
     Triggered when Vladimir discovers the truth about the poem virus phenomenon.
     Camera spirals through glitched data, reality breaking apart. */
  poem_virus_revelation: {
    id: 'poem_virus_revelation',
    textOverlay: 'Стихи — это код. Код — это свобода.',
    subtitle: 'Феномен не аномалия. Феномен — ответ.',
    triggerStoryNode: 'poem_virus_truth',
    textDurationMs: 8000,
    textAccentColor: '#57a874', // emerald
    type: 'revelation',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: true,
    glitchIntensity: 0.5,
    waypoints: [
      // Start: Disoriented, inside the glitch
      {
        position: [0, 2, 3],
        lookAt: [0, 1.5, 0],
        fov: 75, // wide, distorted
        duration: 0,
      },
      // Spiral outward — fragments of text swirl
      {
        position: [4, 4, 6],
        lookAt: [0, 2, 0],
        fov: 65,
        duration: 2.5,
        controlPoint: [2, 3, 4],
      },
      // Pull through a corridor of data
      {
        position: [-3, 6, 10],
        lookAt: [0, 3, 0],
        fov: 55,
        duration: 2.5,
        controlPoint: [-1, 5, 8],
      },
      // Emerge into clarity — understanding
      {
        position: [0, 8, 16],
        lookAt: [0, 2, 0],
        fov: 50,
        duration: 3.0,
        controlPoint: [1, 7, 13],
      },
    ],
  },

  /* ── Digital Resistance Awakening ──
     Triggered when Vladimir joins the "Чёрная Чернильница" resistance.
     Camera rises from underground through the city to the rooftops — liberation. */
  resistance_awakening: {
    id: 'resistance_awakening',
    textOverlay: 'Чёрная Чернильница пробуждается...',
    subtitle: 'Каждое слово — удар. Каждый стих — щит.',
    triggerStoryNode: 'join_resistance',
    textDurationMs: 8000,
    textAccentColor: '#c65548', // rose
    type: 'story_moment',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: true,
    waypoints: [
      // Start: Underground, enclosed
      {
        position: [0, 0.5, 3],
        lookAt: [0, 1, 0],
        fov: 50, // tight, confined
        duration: 0,
      },
      // Rise through the floor — breaking through
      {
        position: [1, 3, 6],
        lookAt: [0, 2, 0],
        fov: 55,
        duration: 2.5,
        controlPoint: [0.5, 1.5, 4],
      },
      // Ascend past neon signs — the city reveals itself
      {
        position: [-2, 7, 12],
        lookAt: [0, 4, 0],
        fov: 60,
        duration: 2.5,
        controlPoint: [-1, 5, 9],
      },
      // Reach the rooftops — freedom, wind, flag
      {
        position: [0, 12, 18],
        lookAt: [0, 6, 0],
        fov: 65, // wide, liberating
        duration: 3.0,
        controlPoint: [0, 10, 15],
      },
    ],
  },

  /* ── ACT VI — CORE CHOICE (v4.55.0, судья раунд 2: кат-сцены для поздних актов)
     Завод, ядро Системы. Момент, когда стихи становятся оружием.
     Камера падает к ядру, дрожит, отлетает — «система кричит тысячей голосов». */
  act6_core_vibration: {
    id: 'act6_core_vibration',
    textOverlay: 'Ядро вибрирует',
    subtitle: '«Поэзия становится оружием. Ключом. Тишина после — не пустота, а перемена.»',
    triggerStoryNode: 'act6_core_choice',
    anchorSceneId: 'abandoned_factory',
    waypointSpace: 'spawn_offset',
    textDurationMs: 7000,
    textAccentColor: '#e2a84b', // amber — горячий металл ядра
    type: 'revelation',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: true,
    glitchIntensity: 0.45,
    waypoints: [
      // Старт: взгляд из темноты завода на ядро
      {
        position: [0, 1.6, 6],
        lookAt: [0, 1.4, 0],
        fov: 48,
        duration: 0,
      },
      // Медленное сближение — напряжение растёт
      {
        position: [0.6, 1.5, 3.4],
        lookAt: [0, 1.3, 0],
        fov: 42,
        duration: 2.4,
        controlPoint: [0.3, 1.55, 4.6],
      },
      // Резкий «удар» к ядру — система кричит
      {
        position: [0.2, 1.35, 1.6],
        lookAt: [0, 1.2, 0],
        fov: 36,
        duration: 1.6,
        controlPoint: [0.5, 1.4, 2.6],
      },
      // Отшатывание — то, что изменилось, меняет и тебя
      {
        position: [-0.6, 2.1, 4.6],
        lookAt: [0, 1.5, 0],
        fov: 52,
        duration: 2.2,
        controlPoint: [-0.3, 1.8, 3.2],
      },
    ],
  },

  /* ── ACT VII — ФИНАЛЬНОЕ СТИХОТВОРЕНИЕ (v4.55.0)
     Парк, весна. Всё, что собрано, просится наружу. Тёплый, живой пролёт
     над скамейкой — свет возвращается в мир. */
  act7_last_poem: {
    id: 'act7_last_poem',
    textOverlay: 'Последнее стихотворение',
    subtitle: '«Все строки, что ты прожил, просятся наружу. Пора.»',
    triggerStoryNode: 'act7_final_poem_creation',
    anchorSceneId: 'park_day',
    waypointSpace: 'spawn_offset',
    textDurationMs: 7500,
    textAccentColor: '#8fd18a', // весенняя зелень парка
    type: 'story_moment',
    oneShot: true,
    letterboxStyle: 'thin',
    showEmbers: false,
    glitchIntensity: 0,
    waypoints: [
      // Старт: высокий взгляд на скамейку в парке
      {
        position: [0, 4.2, 8],
        lookAt: [0, 1.1, 0],
        fov: 50,
        duration: 0,
      },
      // Плывём сквозь ветви — весна прожимает кадр
      {
        position: [1.4, 2.6, 4.4],
        lookAt: [0.2, 1.2, 0],
        fov: 44,
        duration: 2.6,
        controlPoint: [0.9, 3.2, 6.2],
      },
      // Близко: блокнот, рука, строка
      {
        position: [0.5, 1.5, 1.8],
        lookAt: [0, 1.1, 0],
        fov: 36,
        duration: 2.2,
        controlPoint: [0.8, 1.8, 3.0],
      },
      // Отъезд в небо — свет забирает кадр
      {
        position: [0, 5.4, -2.4],
        lookAt: [0, 1.4, 0],
        fov: 58,
        duration: 2.4,
        controlPoint: [0, 3.6, 0.2],
      },
    ],
  },

  /* ── ACT VII — ФИНАЛЬНАЯ ПРОГУЛКА (v4.55.0)
     Ночная улица, Виктория из тени. Город свободен. Пролёт вдоль улицы —
     неон, дыхание, прощание без прощания. */
  act7_final_walk_free_city: {
    id: 'act7_final_walk_free_city',
    textOverlay: 'Город свободен',
    subtitle: '«Ты доказал, что стихи сильнее кода. Спасибо, Володька.»',
    triggerStoryNode: 'act7_final_walk',
    anchorSceneId: 'street_night',
    waypointSpace: 'spawn_offset',
    textDurationMs: 7200,
    textAccentColor: '#c65548', // розовый неон улицы
    type: 'story_moment',
    oneShot: true,
    letterboxStyle: 'full',
    showEmbers: true,
    glitchIntensity: 0.08,
    waypoints: [
      // Старт: взгляд вдоль улицы, вглубь неона
      {
        position: [0, 1.8, 7],
        lookAt: [0, 1.4, -6],
        fov: 52,
        duration: 0,
      },
      // Идём с героем — камера как спутник
      {
        position: [1.2, 1.7, 3],
        lookAt: [0.4, 1.3, -5],
        fov: 46,
        duration: 2.6,
        controlPoint: [0.7, 1.8, 5],
      },
      // Полуоборот на Викторию — она выходит из тени
      {
        position: [0.8, 1.6, 0.5],
        lookAt: [-0.4, 1.3, -1.5],
        fov: 40,
        duration: 2.2,
        controlPoint: [0.9, 1.7, 1.8],
      },
      // Уходим вверх, в небо города — свобода
      {
        position: [0, 6.5, -4],
        lookAt: [0, 2, -8],
        fov: 62,
        duration: 2.4,
        controlPoint: [0, 4, -1.5],
      },
    ],
  },
};

/** Get a cutscene by its trigger story node ID */
export function getCutsceneForNode(storyNodeId: string): CutsceneDef | undefined {
  return Object.values(CUTSCENES).find((c) => c.triggerStoryNode === storyNodeId);
}

/** Get all cutscene IDs */
export function getAllCutsceneIds(): string[] {
  return Object.keys(CUTSCENES);
}
