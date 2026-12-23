export interface LensFlareConfig {
  /** World-space position of the light source */
  lightPosition: [number, number, number];
  /** Number of ghost rings */
  ghostCount: number;
  /** Ghost colors — warm for sun, cool for neon */
  ghostColor: string;
  /** Overall intensity */
  intensity: number;
  /** Whether to show anamorphic horizontal streak */
  anamorphicStreak: boolean;
  /** Streak color */
  streakColor: string;
}

export const LENSFLARE_PRESETS: Record<string, LensFlareConfig> = {
  rooftop_edge: {
    lightPosition: [8, 12, -6],
    ghostCount: 5,
    ghostColor: '#ffaa66',
    intensity: 0.35,
    anamorphicStreak: true,
    streakColor: '#ffcc88',
  },
  street_winter: {
    lightPosition: [5, 15, 3],
    ghostCount: 4,
    ghostColor: '#ffffdd',
    intensity: 0.25,
    anamorphicStreak: true,
    streakColor: '#ffffee',
  },
  park_day: {
    lightPosition: [-6, 14, -5],
    ghostCount: 4,
    ghostColor: '#ffeeaa',
    intensity: 0.2,
    anamorphicStreak: false,
    streakColor: '#ffeeaa',
  },
  abandoned_factory: {
    lightPosition: [4, 8, -3],
    ghostCount: 3,
    ghostColor: '#ffcc66',
    intensity: 0.2,
    anamorphicStreak: false,
    streakColor: '#ffcc66',
  },
};

export const LENSFLARE_SCENES = new Set(Object.keys(LENSFLARE_PRESETS));

