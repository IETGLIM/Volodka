/**
 * Interior shell scale audit.
 *
 * Convention: 1 Three.js unit = 1 metre. Keep measured source AABBs for asset
 * audits, but fit walkable shells by their structural room footprint where an
 * authored model includes decorative geometry beyond its actual walls.
 *
 * CRITICAL: Several shipped "interior" GLBs are Kenney *exterior* buildings
 * (building-type-a / building-c / skyscraper / building-b). Stretching those
 * AABB envelopes to a walkable room places facade posts (~2 m) in the desk
 * volume — monitors disappear, the player reads as outside the visual room,
 * and chimney/antenna posts look like a tripod camera filling the space.
 *
 * Backdrop shells (factory / pier / forest clearing) are outdoor dressing only.
 * Never mount them as walkable envelopes that replace procedural floor/walls.
 */

export type InteriorShellModelId =
  | 'volodkaBedroom'
  | 'cafe'
  | 'office'
  | 'library'
  | 'corridor'
  | 'factory'
  | 'basement'
  | 'pier'
  | 'forestClearing';

/** Measured world AABB of each shell GLB after GLTF node transforms (metres). */
export const INTERIOR_SHELL_SOURCE_BOUNDS_M: Record<
  InteriorShellModelId,
  readonly [number, number, number]
> = {
  /** Metre-scale authored apartment envelope (scripts/generate-volodka-apartment-envelope.mjs). */
  volodkaBedroom: [5, 3, 7.35],
  cafe: [0.8836, 0.8931, 1.09],
  office: [1.36, 2.88, 1.36],
  library: [0.9701, 1.293, 0.94],
  /**
   * FIX v4.14.0: строки ниже переписаны по фактическим замерам GLB на диске
   * (GLB-парсер accessors×node-TRS — правило деавантизации как в three.js).
   * Прежние «документированные» габариты были выдуманы (corridor в 20 раз,
   * pier в 10 раз) — масштабы оболочек считались от лжи и модели уезжали.
   * corridor.glb — 'driveway-long' 0.36×0.01×0.40 (плитка-дорожка, НЕ коридор).
   */
  corridor: [0.36, 0.01, 0.4],
  /** factory.glb — Kenney 'building-a' 2.08×1.47×1.24. */
  factory: [2.08, 1.47, 1.24],
  /** basement.glb — Kenney 'detail-tank' 0.85×0.42×0.52. */
  basement: [0.85, 0.42, 0.52],
  /** pier.glb — Kenney 'path-stones-long' 0.14×0.01×0.40 (манифест-маунт удалён). */
  pier: [0.14, 0.01, 0.4],
  /** forest_clearing.glb — Kenney 'tree-large' 0.21×0.77×0.24 (тоже дерево!). */
  forestClearing: [0.21, 0.77, 0.24],
};

/**
 * Structural fit bounds for walkable shells. The measured AABB can include
 * decorative extrusions (for the apartment, the doorway trim extends beyond
 * the 5×3×7 m wall envelope). Fit the room shell to its architectural footprint
 * so doorways, wall colliders, and attached props share the same coordinates.
 */
const INTERIOR_SHELL_LAYOUT_BOUNDS_M: Partial<
  Record<InteriorShellModelId, readonly [number, number, number]>
> = {
  volodkaBedroom: [5, 3, 7],
};

/**
 * Walkable-room mount policy.
 * `exterior_building` shells must NOT replace procedural floor/walls/ceiling.
 * `backdrop_dressing` shells are outdoor/industrial impostors for SceneBackdropShell only.
 */
export type InteriorShellMountKind =
  | 'walkable_envelope'
  | 'exterior_building'
  | 'backdrop_dressing';

export const INTERIOR_SHELL_MOUNT_KIND: Record<InteriorShellModelId, InteriorShellMountKind> = {
  // Authored metre-scale apartment envelope (not Kenney exterior).
  volodkaBedroom: 'walkable_envelope',
  // Kenney building-c — exterior impostor.
  cafe: 'exterior_building',
  // Kenney building-skyscraper-a — exterior impostor.
  office: 'exterior_building',
  // Kenney building-b — exterior impostor.
  library: 'exterior_building',
  // FIX v4.14.0: corridor.glb — плитка-дорожка 0.4 м, НЕ коридор; маунт через
  // SceneInteriorAssets удалён (визуал коридора полностью процедурный).
  corridor: 'backdrop_dressing',
  // Outdoor / industrial dressing via SceneBackdropShell — not walkable rooms.
  factory: 'backdrop_dressing',
  basement: 'backdrop_dressing',
  pier: 'backdrop_dressing',
  forestClearing: 'backdrop_dressing',
};

/** True when the shell may replace procedural walls of a walkable interior. */
export function isWalkableInteriorShellAllowed(shellId: InteriorShellModelId): boolean {
  return INTERIOR_SHELL_MOUNT_KIND[shellId] === 'walkable_envelope';
}

/** Kenney facade impostors — blocked from AuthoredInteriorShell walkable mounts. */
export function isExteriorBuildingShell(shellId: InteriorShellModelId): boolean {
  return INTERIOR_SHELL_MOUNT_KIND[shellId] === 'exterior_building';
}

/** Factory / pier / forest — backdrop-only; must not own procedural interiors. */
export function isBackdropDressingShell(shellId: InteriorShellModelId): boolean {
  return INTERIOR_SHELL_MOUNT_KIND[shellId] === 'backdrop_dressing';
}

export function getInteriorShellScale(
  shellId: InteriorShellModelId,
  targetBoundsM: readonly [number, number, number],
): [number, number, number] {
  const source =
    INTERIOR_SHELL_LAYOUT_BOUNDS_M[shellId] ?? INTERIOR_SHELL_SOURCE_BOUNDS_M[shellId];
  return [
    targetBoundsM[0] / source[0],
    targetBoundsM[1] / source[1],
    targetBoundsM[2] / source[2],
  ];
}

/** Uniform scale for corridor/rooftop shells placed via SceneInteriorAssets. */
export function getInteriorShellUniformScale(
  shellId: InteriorShellModelId,
  targetBoundsM: readonly [number, number, number],
): number {
  const source = INTERIOR_SHELL_SOURCE_BOUNDS_M[shellId];
  const scaleX = targetBoundsM[0] / source[0];
  const scaleZ = targetBoundsM[2] / source[2];
  return Math.max(scaleX, scaleZ);
}

/** Max/min axis ratio of a non-uniform shell fit — >~1.5 warps furniture proportions. */
export function getInteriorShellScaleAnisotropy(
  scale: readonly [number, number, number],
): number {
  const min = Math.min(scale[0], scale[1], scale[2]);
  const max = Math.max(scale[0], scale[1], scale[2]);
  if (!(min > 1e-6)) return Number.POSITIVE_INFINITY;
  return max / min;
}
