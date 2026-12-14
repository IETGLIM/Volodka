/**
 * Shared world-space layout for the Guild Mainframe's interactive cable tray.
 * The visible mesh and its proximity interaction must move together.
 */
type Vec3 = [number, number, number];

export const GUILD_MAINFRAME_CABLE_TRAY: {
  visualPosition: Vec3;
  visualSize: Vec3;
  interactionPosition: Vec3;
  interactionSize: Vec3;
} = {
  // Mesh center and BoxGeometry dimensions in GuildMainframeVisual.
  visualPosition: [0, 2.85, -2.5],
  visualSize: [10, 0.08, 0.28],
  // The interaction volume sits just below the tray but overlaps its lower edge.
  // Its width preserves the full visible run; its height keeps the prompt reachable
  // from the floor using the shared proximity-radius calculation.
  interactionPosition: [0, 2.5, -2.5],
  interactionSize: [10, 0.7, 0.55],
};
