export interface FireflyConfig {
  count: number;
  position: [number, number, number];
  spread: [number, number, number];
  sizeRange: [number, number];
  color: string;
  glowColor: string;
  pulseSpeed: number;
  pulseAmp: number;
  driftSpeed: number;
}

export const FIREFLY_CONFIGS: Record<string, FireflyConfig> = {
  street_night: {
    count: 18,
    position: [0, 2.5, 0],
    spread: [16, 4, 16],
    sizeRange: [0.02, 0.07],
    color: '#ffddaa',
    glowColor: '#ffaa44',
    pulseSpeed: 0.5,
    pulseAmp: 0.55,
    driftSpeed: 0.1,
  },
  volodka_room: {
    count: 8,
    position: [0, 1.8, 0],
    spread: [5, 2.5, 5],
    sizeRange: [0.02, 0.05],
    color: '#aaccff',
    glowColor: '#6688cc',
    pulseSpeed: 0.7,
    pulseAmp: 0.4,
    driftSpeed: 0.06,
  },
  chk_forest_zorge: {
    count: 25,
    position: [0, 1.5, 0],
    spread: [14, 3, 14],
    sizeRange: [0.04, 0.12],
    color: '#ffee88',
    glowColor: '#ffcc44',
    pulseSpeed: 0.6,
    pulseAmp: 0.7,
    driftSpeed: 0.15,
  },
  chk_campfire_night: {
    count: 15,
    position: [0, 1.5, 0],
    spread: [10, 3, 10],
    sizeRange: [0.03, 0.09],
    color: '#ffdd88',
    glowColor: '#ffaa44',
    pulseSpeed: 0.5,
    pulseAmp: 0.65,
    driftSpeed: 0.12,
  },
  sleep_dream: {
    count: 35,
    position: [0, 2.5, 0],
    spread: [20, 6, 20],
    sizeRange: [0.04, 0.14],
    color: '#ddbbff',
    glowColor: '#aa66ff',
    pulseSpeed: 0.4,
    pulseAmp: 0.8,
    driftSpeed: 0.1,
  },
  park_day: {
    count: 12,
    position: [0, 2, 0],
    spread: [16, 4, 16],
    sizeRange: [0.02, 0.06],
    color: '#eeffcc',
    glowColor: '#aadd88',
    pulseSpeed: 0.8,
    pulseAmp: 0.5,
    driftSpeed: 0.08,
  },
  river_pier: {
    count: 10,
    position: [0, 2, 0],
    spread: [12, 4, 8],
    sizeRange: [0.03, 0.08],
    color: '#ffddaa',
    glowColor: '#ffaa55',
    pulseSpeed: 0.55,
    pulseAmp: 0.6,
    driftSpeed: 0.1,
  },
  pier_evening: {
    count: 12,
    position: [0, 2, 0],
    spread: [12, 4, 8],
    sizeRange: [0.03, 0.09],
    color: '#ffddaa',
    glowColor: '#ffaa55',
    pulseSpeed: 0.5,
    pulseAmp: 0.65,
    driftSpeed: 0.1,
  },
};

/** Scenes that get firefly particles — fairy-tale / warm evening atmosphere */
export const FIREFLY_SCENES = new Set(Object.keys(FIREFLY_CONFIGS));

