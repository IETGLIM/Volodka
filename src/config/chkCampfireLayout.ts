/**
 * Shared world-space layout for the ChK campfire and its ash-circle interaction.
 * Keep the examine volume on the authored hearth across all inherited scene variants.
 */
type Vec3 = [number, number, number];

export const CHK_CAMPFIRE_HEARTH: {
  position: Vec3;
  ashRingRadius: number;
  ashInteractionPosition: Vec3;
  ashInteractionSize: Vec3;
} = {
  position: [0, 0, 0],
  ashRingRadius: 1.8,
  // Slightly above the ground, centered on the fire ring, with a footprint
  // that covers the visible ash circle and a floor-reachable proximity range.
  ashInteractionPosition: [0, 0.3, 0],
  ashInteractionSize: [3.6, 0.5, 3.6],
};
