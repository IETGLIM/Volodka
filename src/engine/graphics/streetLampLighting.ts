/**
 * Shared placement and photometric tuning for the authored street sodium lamp.
 * The GLB, point practical and volumetric shaft all read from this one source.
 */
export const STREET_LAMP_BASE_POSITION: [number, number, number] = [5.8, 0, 2.8];
export const STREET_LAMP_HEAD_HEIGHT = 4.2;
export const STREET_LAMP_HEAD_POSITION: [number, number, number] = [
  STREET_LAMP_BASE_POSITION[0],
  STREET_LAMP_HEAD_HEIGHT,
  STREET_LAMP_BASE_POSITION[2],
];
export const STREET_LAMP_SHAFT_HEIGHT = STREET_LAMP_HEAD_HEIGHT;
export const STREET_LAMP_SHAFT_POSITION: [number, number, number] = [
  STREET_LAMP_BASE_POSITION[0],
  STREET_LAMP_SHAFT_HEIGHT / 2,
  STREET_LAMP_BASE_POSITION[2],
];
export const STREET_LAMP_RAY_COLOR = '#d6a06a';
export const STREET_LAMP_DUST_COLOR = '#e4bd91';
export const STREET_LAMP_PRACTICAL_COLOR = '#e5ad76';
export const STREET_LAMP_PRACTICAL_INTENSITY = 1.85;

/** Restrained ballast flutter; avoids harsh strobing while keeping the lamp alive. */
export function getStreetLampIntensity(elapsedSeconds: number): number {
  const time = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const slowBreath = 0.965 + Math.sin(time * 0.72) * 0.025;
  const ballastFlutter = Math.pow(Math.max(0, Math.sin(time * 5.2 + 1.4)), 18);
  return STREET_LAMP_PRACTICAL_INTENSITY * slowBreath * (1 - ballastFlutter * 0.13);
}
