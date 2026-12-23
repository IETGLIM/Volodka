/**
 * Static production-readiness audit for every registered location.
 * Static success is never treated as runtime acceptance.
 */
import { closeSync, existsSync, openSync, readSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENE_IDS, type SceneId } from '@/config/sceneIds';
import { SCENE_DEFINITIONS } from '@/config/sceneDefinitions';
import { SCENE_SCHEDULE_PARENT, resolveDerivedSceneId } from '@/config/sceneInheritance';
import {
  getSceneAssetOwnership,
  getSceneAssetQualityAvailability,
  validateSceneAssetOwnershipConflicts,
} from '@/config/assetOwnership';
import { getScenePropDressing } from '@/config/scenePropDressing';
import { getSceneManifestAssets } from '@/config/sceneManifestAssets';
import { getSceneInteriorAssets } from '@/config/sceneInteriorAssets';
import { getSceneBackdropShell } from '@/config/sceneBackdropShells';
import { getSceneAuthoredModelUrls } from '@/config/sceneAuthoredModelUrls';
import { getSceneStreetDressingUrls } from '@/config/streetDressingGpuUrls';
import { INTERIOR_SHELL_MODELS } from '@/config/interiorShellModels';
import { getPropModelDefinition } from '@/config/propModelRegistry';
import { getAssetDefinition, isAssetEffectiveShipped } from '@/config/assetManifest';
import { resolveNpcModelUrl, isNpcMeshOnDisk } from '@/config/npcModelRegistry';
import { ALL_NPC_DEFINITIONS } from '@/data/allNpcDefinitions';
import { NPC_SCHEDULES, ACT_SCHEDULE_OVERRIDES } from '@/data/npcSchedules';
import { TRIGGER_ZONES } from '@/data/triggerZones';
import { AMBIENT_SOUNDS, resolveAmbienceForScene } from '@/data/ambientSounds';
import { getSceneAudioProfile } from '@/config/proceduralAudioCatalog';
import { QUALITY_PRESETS } from '@/engine/graphics/qualityPresets';
import { runPlacementAudit } from '@/engine/scene/placementAudit';
import {
  RUNTIME_ACCEPTANCE_CHECKS,
  SCENE_RUNTIME_ACCEPTANCE,
  validateRuntimeAcceptanceEvidence,
} from '@/config/sceneRuntimeAcceptance';
import {
  VISUAL_COMPONENT_TO_SCENE_ROOT,
  VISUAL_SCENE_ROOTS,
  validateAllSceneIdInvariants,
} from '@/config/sceneIdInvariants';
import type { SceneDefinition } from '@/shared/types/sceneDefinition';
import { validateContentPipeline } from '@/shared/validation/contentPipelineValidator';
import { validateGlbContainer } from '@/config/glbBinaryAudit';

export type ReadinessDomain =
  | 'geometry' | 'navigation' | 'visual' | 'assets' | 'npc'
  | 'lighting' | 'audio' | 'collision' | 'quality' | 'runtime';
export type ReadinessStatus = 'pass' | 'fail' | 'review' | 'unverified';
export type ReadinessSeverity = 'blocker' | 'review' | 'unverified';

export interface ReadinessFinding {
  sceneId?: SceneId;
  domain: ReadinessDomain | 'global';
  severity: ReadinessSeverity;
  code: string;
  message: string;
}
export interface ReadinessDomainResult {
  status: ReadinessStatus;
  checks: number;
  findings: ReadinessFinding[];
}
export interface SceneReadinessMetrics {
  dimensionsM: [number, number, number];
  floors: number;
  walls: number;
  obstacles: number;
  ceilings: number;
  doorways: number;
  exits: number;
  scenePointLights: number;
  triggerZones: number;
  triggerZoneProps: number;
  staticProps: number;
  manifestAssets: number;
  interiorAssets: number;
  authoredModelUrls: number;
  streetDressingUrls: number;
  scheduledNpcIds: string[];
  ownershipEntries: number;
}
export interface SceneReadinessRecord {
  sceneId: SceneId;
  name: string;
  visualComponent: string;
  visualRoot: SceneId;
  productionReady: false;
  overallStatus: 'blocked' | 'needs-review' | 'awaiting-runtime';
  metrics: SceneReadinessMetrics;
  domains: Record<ReadinessDomain, ReadinessDomainResult>;
}
export interface SceneProductionReadinessReport {
  productionReady: false;
  overallStatus: 'blocked' | 'needs-review' | 'awaiting-runtime';
  sceneCount: number;
  staticBlockerCount: number;
  reviewCount: number;
  unverifiedCount: number;
  globalFindings: ReadinessFinding[];
  scenes: SceneReadinessRecord[];
}

type NavigationDefinition = Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC_ROOT = path.join(REPO_ROOT, 'public');
const POSITION_EPSILON = 0.025;
const DOMAINS: ReadinessDomain[] = [
  'geometry', 'navigation', 'visual', 'assets', 'npc',
  'lighting', 'audio', 'collision', 'quality', 'runtime',
];

function makeDomains(): Record<ReadinessDomain, ReadinessDomainResult> {
  const result = {} as Record<ReadinessDomain, ReadinessDomainResult>;
  for (const domain of DOMAINS) {
    result[domain] = { status: 'pass', checks: 0, findings: [] };
  }
  return result;
}
function finiteTuple(values: readonly number[]): boolean {
  return values.every(Number.isFinite);
}
function validHexColor(value: string): boolean {
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
}
function statusFor(result: ReadinessDomainResult): ReadinessStatus {
  if (result.findings.some((finding) => finding.severity === 'blocker')) return 'fail';
  if (result.findings.some((finding) => finding.severity === 'review')) return 'review';
  if (result.checks === 0 || result.findings.some((finding) => finding.severity === 'unverified')) {
    return 'unverified';
  }
  return 'pass';
}
function overallStatus(
  domains: Record<ReadinessDomain, ReadinessDomainResult>,
): SceneReadinessRecord['overallStatus'] {
  const values = Object.values(domains);
  if (values.some((domain) => domain.status === 'fail')) return 'blocked';
  if (values.some((domain) => domain.status === 'review')) return 'needs-review';
  return 'awaiting-runtime';
}

type FileState =
  | { status: 'ok' }
  | { status: 'external'; message: string }
  | { status: 'missing' | 'invalid'; message: string };

const fileCache = new Map<string, FileState>();
function inspectPublicFile(url: string): FileState {
  const cached = fileCache.get(url);
  if (cached) return cached;

  const clean = url.split(/[?#]/, 1)[0].trim();
  if (/^(?:https?:)?\/\//i.test(clean)) {
    const result: FileState = { status: 'external', message: 'внешний URL не подтверждён как локально поставляемый' };
    fileCache.set(url, result);
    return result;
  }
  const relative = clean.replace(/^(?:\.\/|\/)+/, '');
  const resolvedPath = path.resolve(PUBLIC_ROOT, relative);
  if (!clean || (resolvedPath !== PUBLIC_ROOT && !resolvedPath.startsWith(PUBLIC_ROOT + path.sep))) {
    const result: FileState = { status: 'invalid', message: 'путь выходит за пределы public' };
    fileCache.set(url, result);
    return result;
  }
  if (!existsSync(resolvedPath)) {
    const result: FileState = { status: 'missing', message: 'файл не найден в public' };
    fileCache.set(url, result);
    return result;
  }

  if (/\.glb$/i.test(resolvedPath)) {
    let fd: number | undefined;
    try {
      const fileDescriptor = openSync(resolvedPath, 'r');
      fd = fileDescriptor;
      const validationError = validateGlbContainer((offset, length) => {
        const chunk = Buffer.alloc(length);
        const bytesRead = readSync(fileDescriptor, chunk, 0, length, offset);
        return chunk.subarray(0, bytesRead);
      }, statSync(resolvedPath).size);
      if (validationError) {
        const result: FileState = { status: 'invalid', message: validationError };
        fileCache.set(url, result);
        return result;
      }
    } catch {
      const result: FileState = { status: 'invalid', message: 'не удалось структурно прочитать GLB' };
      fileCache.set(url, result);
      return result;
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }
  const result: FileState = { status: 'ok' };
  fileCache.set(url, result);
  return result;
}

function addAssetUrlFinding(
  context: string,
  url: string,
  add: (domain: ReadinessDomain, severity: ReadinessSeverity, code: string, message: string) => void,
): void {
  const state = inspectPublicFile(url);
  if (state.status === 'ok') return;
  add(
    'assets',
    state.status === 'external' ? 'review' : 'blocker',
    state.status === 'external' ? 'external-asset' : state.status === 'missing' ? 'missing-asset-file' : 'invalid-asset-file',
    context + ': ' + url + ' — ' + state.message,
  );
}

function inspectManifestAsset(
  assetId: string,
  context: string,
  add: (domain: ReadinessDomain, severity: ReadinessSeverity, code: string, message: string) => void,
): void {
  const asset = getAssetDefinition(assetId);
  if (!asset) {
    add('assets', 'blocker', 'unknown-manifest-asset', context + ': неизвестный assetId ' + assetId);
    return;
  }
  if (!isAssetEffectiveShipped(assetId)) {
    add('assets', 'blocker', 'unshipped-manifest-asset', context + ': ' + assetId + ' не поставляется; GltfAsset вернёт null');
    return;
  }
  const urls = [
    ...asset.lods.map((lod) => lod.url),
    ...Object.values(asset.variants ?? {}).filter((url): url is string => Boolean(url)),
    ...(asset.bakedLightmap ? [asset.bakedLightmap] : []),
    ...(asset.impostor ? [asset.impostor.url] : []),
  ];
  if (urls.length === 0) {
    add('assets', 'blocker', 'manifest-asset-without-url', context + ': ' + assetId + ' не имеет URL');
    return;
  }
  for (const url of new Set(urls)) addAssetUrlFinding(context + ' (' + assetId + ')', url, add);
}

/** Pure navigation contract check, also used by focused unit tests. */
export function inspectSceneNavigationContract(
  sceneId: SceneId,
  definition: NavigationDefinition,
  validSceneIds: ReadonlySet<string>,
  sceneDefinitions: Readonly<Record<SceneId, Pick<SceneDefinition, 'dimensions'>>>,
): ReadinessFinding[] {
  const findings: ReadinessFinding[] = [];
  const add = (severity: ReadinessSeverity, code: string, message: string) => {
    findings.push({ sceneId, domain: 'navigation', severity, code, message });
  };

  const doorwayIds = new Set<string>();
  for (const doorway of definition.doorways) {
    if (doorwayIds.has(doorway.id)) {
      add('blocker', 'duplicate-doorway-id', 'идентификатор проёма ' + doorway.id + ' объявлен повторно');
    }
    doorwayIds.add(doorway.id);
    const height = doorway.height ?? 2.2;
    if (!doorway.id || !Number.isFinite(doorway.width) || doorway.width <= 0 ||
        !Number.isFinite(height) || height <= 0 || !finiteTuple(doorway.position)) {
      add('blocker', 'invalid-doorway', 'проём ' + doorway.id + ' имеет некорректные размеры или координаты');
    }
    if (
      Math.abs(doorway.position[0]) > definition.dimensions[0] / 2 + 0.05 ||
      Math.abs(doorway.position[2]) > definition.dimensions[2] / 2 + 0.05
    ) {
      add('blocker', 'doorway-out-of-bounds', 'проём ' + doorway.id + ' расположен за пределами сцены');
    }
  }

  const exitIds = new Set<string>();
  for (const exit of definition.exits) {
    if (exitIds.has(exit.id)) add('blocker', 'duplicate-exit-id', 'идентификатор выхода ' + exit.id + ' объявлен повторно');
    exitIds.add(exit.id);
    if (!validSceneIds.has(exit.targetScene)) {
      add('blocker', 'unknown-exit-target', 'выход ' + exit.id + ' ведёт в неизвестную сцену ' + exit.targetScene);
    }
    if (!finiteTuple(exit.position) || !finiteTuple(exit.spawnPosition) || !Number.isFinite(exit.spawnRotation)) {
      add('blocker', 'invalid-exit-transform', 'выход ' + exit.id + ' содержит некорректные координаты или поворот');
    } else if (
      Math.abs(exit.position[0]) > definition.dimensions[0] / 2 + 0.05 ||
      Math.abs(exit.position[2]) > definition.dimensions[2] / 2 + 0.05
    ) {
      add('blocker', 'exit-trigger-out-of-bounds', 'триггер выхода ' + exit.id + ' расположен за пределами размеров сцены');
    }

    // An exit is only usable when its arrival point is inside the destination
    // scene's horizontal world bounds. Checking the source trigger alone can
    // leave the player stranded outside the target scene after a transition.
    if (finiteTuple(exit.spawnPosition)) {
      const targetDefinition = sceneDefinitions[exit.targetScene];
      if (
        targetDefinition &&
        (
          Math.abs(exit.spawnPosition[0]) > targetDefinition.dimensions[0] / 2 + 0.05 ||
          Math.abs(exit.spawnPosition[2]) > targetDefinition.dimensions[2] / 2 + 0.05
        )
      ) {
        add(
          'blocker',
          'exit-spawn-out-of-target-bounds',
          'точка появления выхода ' + exit.id + ' находится за пределами целевой сцены ' + exit.targetScene,
        );
      }
    }

    if (exit.connectionType === 'portal') {
      if (exit.doorwayId) {
        add(
          'blocker',
          'portal-has-doorway-link',
          'сценарный портал ' + exit.id + ' не должен ссылаться на физический DoorwayDef',
        );
      }
      continue;
    }
    if (!exit.doorwayId) {
      if (exit.connectionType === 'doorway') {
        add('blocker', 'missing-doorway-link', 'физический выход ' + exit.id + ' не связан с DoorwayDef');
      } else {
        add('review', 'unlinked-exit', 'выход ' + exit.id + ' не связан с DoorwayDef');
      }
      continue;
    }
    const matches = definition.doorways.filter((doorway) => doorway.id === exit.doorwayId);
    if (matches.length !== 1) {
      add('blocker', 'broken-doorway-link', 'выход ' + exit.id + ' ссылается на ' + exit.doorwayId + '; найдено проёмов: ' + matches.length);
      continue;
    }
    if (!exit.position.every((value, index) => Math.abs(value - matches[0].position[index]) <= POSITION_EPSILON)) {
      add('blocker', 'exit-doorway-position-drift', 'координаты выхода ' + exit.id + ' расходятся с центром проёма ' + exit.doorwayId);
    }
  }
  return findings;
}

function scheduleAncestors(sceneId: SceneId): Set<string> {
  const ancestors = new Set<string>([sceneId]);
  let current = sceneId;
  while (SCENE_SCHEDULE_PARENT[current as SceneId]) {
    const parent = SCENE_SCHEDULE_PARENT[current as SceneId]!;
    if (ancestors.has(parent)) break;
    ancestors.add(parent);
    current = parent;
  }
  return ancestors;
}

function schedulesForScene(sceneId: SceneId) {
  const ancestors = scheduleAncestors(sceneId);
  const schedules = [
    ...NPC_SCHEDULES.map((schedule) => ({ id: schedule.id, npcId: schedule.npcId, entries: schedule.entries })),
    ...ACT_SCHEDULE_OVERRIDES.map((override) => ({ id: override.id, npcId: override.npcId, entries: override.entries })),
  ];
  return schedules
    .map((schedule) => ({ ...schedule, entries: schedule.entries.filter((entry) => ancestors.has(entry.sceneId)) }))
    .filter((schedule) => schedule.entries.length > 0);
}

function makeCollector(sceneId: SceneId) {
  const domains = makeDomains();
  const add = (domain: ReadinessDomain, severity: ReadinessSeverity, code: string, message: string) => {
    domains[domain].findings.push({ sceneId, domain, severity, code, message });
  };
  const check = (domain: ReadinessDomain, count = 1) => { domains[domain].checks += count; };
  return { domains, add, check };
}

function inspectGeometry(
  def: SceneDefinition,
  add: ReturnType<typeof makeCollector>['add'],
  check: ReturnType<typeof makeCollector>['check'],
): void {
  check('geometry');
  if (!finiteTuple(def.dimensions) || def.dimensions.some((value) => value <= 0)) {
    add('geometry', 'blocker', 'invalid-scene-dimensions', 'размеры сцены должны быть конечными положительными числами');
  }
  const groups = [
    ['floors', def.floors],
    ['walls', def.walls],
    ['obstacles', def.obstacles],
    ['ceilings', def.ceilings],
  ] as const;
  for (const [name, colliders] of groups) {
    check('geometry', colliders.length);
    for (let index = 0; index < colliders.length; index += 1) {
      const collider = colliders[index];
      const validSize = finiteTuple(collider.size) && collider.size.every((value) => value > 0);
      const validTransform = finiteTuple(collider.position) &&
        (collider.rotation === undefined || Number.isFinite(collider.rotation));
      if (!validSize || !validTransform) {
        add('geometry', 'blocker', 'invalid-collider', name + '[' + index + '] имеет некорректные half-extents или transform');
      }
      if (name === 'floors' && !collider.footstepMaterial) {
        add('geometry', 'blocker', 'floor-without-material', 'floors[' + index + '] не задаёт материал шагов');
      }
    }
  }
  if (def.floors.length === 0) add('geometry', 'blocker', 'scene-without-floor', 'у сцены нет физической поверхности пола');
  if (def.hasCeiling && def.ceilings.length === 0) {
    add('geometry', 'review', 'ceiling-collider-not-declared', 'hasCeiling=true, но потолочный коллайдер не описан');
  }
  if (!def.hasCeiling && def.ceilings.length > 0) {
    add('geometry', 'review', 'unexpected-ceiling-collider', 'потолочные коллайдеры заданы при hasCeiling=false');
  }
  check('geometry');
  if (!finiteTuple(def.defaultSpawn)) {
    add('geometry', 'blocker', 'invalid-default-spawn', 'defaultSpawn содержит нечисловые координаты');
  } else if (
    Math.abs(def.defaultSpawn[0]) > def.dimensions[0] / 2 + 0.05 ||
    Math.abs(def.defaultSpawn[2]) > def.dimensions[2] / 2 + 0.05
  ) {
    add('geometry', 'blocker', 'default-spawn-out-of-bounds', 'defaultSpawn расположен за пределами размеров сцены');
  }
}

function inspectSceneAssets(
  sceneId: SceneId,
  add: ReturnType<typeof makeCollector>['add'],
  check: ReturnType<typeof makeCollector>['check'],
) {
  const seenProps = new Set<string>();
  const inspectProp = (propId: string, context: string) => {
    check('assets');
    const definition = getPropModelDefinition(propId);
    if (!definition) {
      add('assets', 'blocker', 'unrenderable-prop', context + ': ' + propId + ' не разрешается в getPropModelDefinition; компонент пропускает модель');
      return;
    }
    if (seenProps.has(propId)) return;
    seenProps.add(propId);
    addAssetUrlFinding(context + ' (' + propId + ')', definition.url, add);
  };

  const dressing = getScenePropDressing(sceneId);
  for (const placement of dressing) inspectProp(placement.propModelId, 'ScenePropDressing');
  const triggerProps = TRIGGER_ZONES.filter((zone) => zone.sceneId === sceneId && Boolean(zone.propModelId));
  for (const zone of triggerProps) inspectProp(zone.propModelId!, 'TriggerZone ' + zone.id);

  const manifest = getSceneManifestAssets(sceneId);
  for (const placement of manifest) {
    check('assets');
    inspectManifestAsset(placement.assetId, 'SceneManifestAssets', add);
  }
  const interiors = getSceneInteriorAssets(sceneId);
  for (const placement of interiors) {
    check('assets');
    inspectManifestAsset(placement.assetId, 'SceneInteriorAssets', add);
  }

  // These GLBs are mounted directly by scene visuals and intentionally bypass
  // prop/manifest registries; validate them here so a missing room model cannot
  // hide behind otherwise-green manifest and ownership checks.
  const authoredModelUrls = getSceneAuthoredModelUrls(sceneId);
  authoredModelUrls.forEach((url, index) => {
    check('assets');
    addAssetUrlFinding('SceneAuthoredModelUrls[' + index + ']', url, add);
  });

  // Street and plaza GLBs share one quality/ownership-aware runtime registry.
  // Audit that exact source instead of maintaining duplicate URL lists here.
  const streetDressingUrls = getSceneStreetDressingUrls(sceneId);
  streetDressingUrls.forEach((url, index) => {
    check('assets');
    addAssetUrlFinding('SceneStreetDressingUrls[' + index + ']', url, add);
  });

  // Authored walkable shells are mounted directly by AuthoredInteriorShell,
  // not through SceneBackdropShell / SceneInteriorAssets.
  for (const entry of getSceneAssetOwnership(sceneId)) {
    if (entry.slot !== 'interior_shell') continue;
    if (entry.owner === 'authored_shell') {
      for (const assetId of entry.assetIds ?? []) {
        check('assets');
        inspectManifestAsset(assetId, 'AuthoredInteriorShell ownership', add);
      }
    } else if (
      entry.owner === 'kenney_fallback' &&
      (entry.assetIds?.length ?? 0) > 0 &&
      getSceneInteriorAssets(sceneId).length === 0 &&
      !getSceneBackdropShell(sceneId)
    ) {
      add(
        'assets',
        'review',
        'inactive-shell-ownership',
        'assetOwnership объявляет Kenney shell, но активного mount в SceneInteriorAssets/SceneBackdropShell нет; уточнить, это намеренный процедурный fallback или устаревшая запись',
      );
    }
  }

  const backdrop = getSceneBackdropShell(sceneId);
  if (backdrop) {
    check('assets');
    const shellKey = Object.entries(INTERIOR_SHELL_MODELS).find(([, url]) => url === backdrop.url)?.[0];
    const shellManifestIds: Record<string, string> = {
      volodkaBedroom: 'interior_room_bedroom',
      cafe: 'interior_cafe',
      office: 'interior_office',
      library: 'interior_library',
      factory: 'interior_factory',
      basement: 'interior_basement',
      forestClearing: 'interior_forest_clearing',
    };
    const assetId = shellKey ? shellManifestIds[shellKey] : undefined;
    if (assetId) inspectManifestAsset(assetId, 'SceneBackdropShell', add);
    else addAssetUrlFinding('SceneBackdropShell', backdrop.url, add);
  }

  return {
    staticProps: dressing.length,
    triggerProps: triggerProps.length,
    manifestAssets: manifest.length,
    interiorAssets: interiors.length,
    authoredModelUrls: authoredModelUrls.length,
    streetDressingUrls: streetDressingUrls.length,
  };
}

function inspectLighting(
  def: SceneDefinition,
  add: ReturnType<typeof makeCollector>['add'],
  check: ReturnType<typeof makeCollector>['check'],
): void {
  check('lighting', 2);
  if (!validHexColor(def.ambientColor)) add('lighting', 'blocker', 'invalid-ambient-color', 'ambientColor должен быть HEX-цветом');
  if (!validHexColor(def.groundColor)) add('lighting', 'blocker', 'invalid-ground-color', 'groundColor должен быть HEX-цветом');
  if (!Number.isFinite(def.ambientIntensity) || def.ambientIntensity < 0) {
    add('lighting', 'blocker', 'invalid-ambient-intensity', 'ambientIntensity должен быть конечным числом >= 0');
  }
  check('lighting', def.lights.length);
  def.lights.forEach((light, index) => {
    if (
      !finiteTuple(light.position) ||
      !Number.isFinite(light.intensity) || light.intensity < 0 ||
      !Number.isFinite(light.distance) || light.distance <= 0 ||
      !validHexColor(light.color)
    ) {
      add('lighting', 'blocker', 'invalid-point-light', 'lights[' + index + '] имеет некорректные параметры');
    }
  });
  if (def.fog) {
    check('lighting');
    if (
      !Number.isFinite(def.fog.near) || !Number.isFinite(def.fog.far) ||
      def.fog.near < 0 || def.fog.far <= def.fog.near ||
      (def.fog.fogColor !== undefined && !validHexColor(def.fog.fogColor))
    ) add('lighting', 'blocker', 'invalid-fog-config', 'fog.near/far/color заданы некорректно');
  }
  add('lighting', 'unverified', 'lighting-runtime-unverified', 'баланс света, тени и постобработка требуют проверки в рендере');
}

function inspectAudio(
  sceneId: SceneId,
  add: ReturnType<typeof makeCollector>['add'],
  check: ReturnType<typeof makeCollector>['check'],
): void {
  check('audio');
  const profile = getSceneAudioProfile(sceneId);
  if (!profile || !profile.reverbPreset || !profile.musicMood) {
    add('audio', 'blocker', 'missing-music-profile', 'нет разрешимого профиля музыки и реверберации');
  }
  for (const [label, hour] of [['day', 12], ['night', 0]] as const) {
    check('audio');
    const ambience = resolveAmbienceForScene(sceneId, hour);
    if (!ambience) add('audio', 'blocker', 'missing-ambience-' + label, 'не разрешается процедурный ambient: ' + label);
    else if (!(ambience.sound in AMBIENT_SOUNDS)) {
      add('audio', 'blocker', 'unknown-ambience-' + label, 'неизвестный ambient type: ' + ambience.sound);
    }
  }
  add('audio', 'unverified', 'audio-runtime-unverified', 'реальное воспроизведение, уровни громкости и переходы требуют прослушивания в игре');
}

function inspectNpcSchedules(
  sceneId: SceneId,
  add: ReturnType<typeof makeCollector>['add'],
  check: ReturnType<typeof makeCollector>['check'],
): string[] {
  const schedules = schedulesForScene(sceneId);
  const knownNpcIds = new Set(ALL_NPC_DEFINITIONS.map((npc) => npc.id));
  const scheduledIds = [...new Set(schedules.map((schedule) => schedule.npcId))];
  for (const schedule of schedules) {
    check('npc', schedule.entries.length);
    if (!knownNpcIds.has(schedule.npcId)) {
      add('npc', 'blocker', 'unknown-scheduled-npc', schedule.id + ' ссылается на неизвестного NPC ' + schedule.npcId);
    }
    for (const entry of schedule.entries) {
      if (
        !Number.isFinite(entry.startHour) || !Number.isFinite(entry.endHour) ||
        entry.startHour < 0 || entry.endHour > 24 || entry.endHour <= entry.startHour
      ) add('npc', 'blocker', 'invalid-npc-time-window', schedule.id + ' содержит некорректный временной интервал');
    }
  }

  for (const npcId of scheduledIds) {
    if (!knownNpcIds.has(npcId)) continue;
    check('npc');
    if (!isNpcMeshOnDisk(npcId)) {
      add('npc', 'review', 'npc-procedural-fallback', npcId + ': GLB не зарегистрирован; используется процедурная модель/fallback');
      continue;
    }
    const url = resolveNpcModelUrl(npcId);
    if (!url) add('npc', 'blocker', 'npc-mesh-url-missing', npcId + ': модель отмечена доступной, но URL не разрешается');
    else addAssetUrlFinding('NPC ' + npcId, url, add);
  }
  add('npc', 'unverified', 'npc-runtime-unverified', 'появление NPC, анимации, позы и отсутствие клиппинга требуют проверки в игре');
  return scheduledIds;
}

function inspectQuality(
  sceneId: SceneId,
  add: ReturnType<typeof makeCollector>['add'],
  check: ReturnType<typeof makeCollector>['check'],
): void {
  for (const preset of Object.values(QUALITY_PRESETS)) {
    check('quality');
    const [minDpr, maxDpr] = preset.dpr;
    if (
      !Number.isFinite(minDpr) || !Number.isFinite(maxDpr) ||
      minDpr <= 0 || maxDpr < minDpr ||
      !Number.isFinite(preset.effectsScale) || preset.effectsScale < 0 || preset.effectsScale > 1 ||
      !Number.isFinite(preset.maxDrawDistance) || preset.maxDrawDistance <= 0
    ) add('quality', 'blocker', 'invalid-quality-preset', 'пресет ' + preset.id + ' имеет некорректные бюджеты');
  }
  const ownership = getSceneAssetOwnership(sceneId);
  check('quality', ownership.length * 2);
  for (const entry of ownership) {
    for (const tier of ['lite', 'highUltra'] as const) {
      const availability = getSceneAssetQualityAvailability(sceneId, entry.slot, tier);
      if (availability !== entry.quality[tier]) {
        add('quality', 'blocker', 'quality-policy-drift', entry.slot + ': ' + tier + ' diverges from ownership metadata');
      }
    }
  }
  add('quality', 'unverified', 'device-quality-unverified', 'Low/Medium/High/Ultra и Auto требуют проверки на реальных GPU и мобильных устройствах');
}

function inspectVisual(
  sceneId: SceneId,
  def: SceneDefinition,
  add: ReturnType<typeof makeCollector>['add'],
  check: ReturnType<typeof makeCollector>['check'],
): SceneId {
  check('visual', 2);
  const root = resolveDerivedSceneId(sceneId);
  const mapped = VISUAL_COMPONENT_TO_SCENE_ROOT[def.visualComponent];
  if (!mapped || !VISUAL_SCENE_ROOTS.has(root) || mapped !== root) {
    add('visual', 'blocker', 'visual-root-mismatch', 'visualComponent ' + def.visualComponent + ' не соответствует visual root ' + root);
  }
  add('visual', 'unverified', 'visual-runtime-unverified', 'композицию, материалы, наполнение и качество кадра нельзя подтвердить только по реестру');
  return root;
}

/** Build a diagnostic report; this function never marks a scene production-ready. */
export function runSceneProductionReadinessAudit(): SceneProductionReadinessReport {
  fileCache.clear();
  const validSceneIds = new Set<string>(SCENE_IDS);
  const placementAudit = runPlacementAudit();
  const problemsByScene = new Map<string, typeof placementAudit.problems>();
  for (const problem of placementAudit.problems) {
    const bucket = problemsByScene.get(problem.scene) ?? [];
    bucket.push(problem);
    problemsByScene.set(problem.scene, bucket);
  }

  const globalFindings: ReadinessFinding[] = [
    ...validateAllSceneIdInvariants().map((message) => ({
      domain: 'global' as const,
      severity: 'blocker' as const,
      code: 'scene-registry-invariant',
      message,
    })),
    ...validateSceneAssetOwnershipConflicts().map((message) => ({
      domain: 'global' as const,
      severity: 'blocker' as const,
      code: 'asset-ownership-conflict',
      message,
    })),
    ...validateContentPipeline().issues.map((contentIssue) => ({
      domain: 'global' as const,
      severity: contentIssue.severity === 'error' ? 'blocker' as const : 'review' as const,
      code: 'content-pipeline-' + contentIssue.category,
      message: contentIssue.path + ': ' + contentIssue.message,
    })),
  ];

  const scenes = SCENE_IDS.map((sceneId): SceneReadinessRecord => {
    const def = SCENE_DEFINITIONS[sceneId];
    const { domains, add, check } = makeCollector(sceneId);
    inspectGeometry(def, add, check);

    const navigationFindings = inspectSceneNavigationContract(sceneId, def, validSceneIds, SCENE_DEFINITIONS);
    domains.navigation.checks += def.doorways.length + def.exits.length;
    domains.navigation.findings.push(...navigationFindings);
    add('navigation', 'unverified', 'navigation-runtime-unverified', 'двери, переходы и точки появления требуют проверки в живой игре');

    const visualRoot = inspectVisual(sceneId, def, add, check);
    const assetMetrics = inspectSceneAssets(sceneId, add, check);
    add('assets', 'unverified', 'asset-render-unverified', 'наличие GLB не доказывает успешную загрузку, декодирование и корректное отображение в WebGL');

    const scheduledNpcIds = inspectNpcSchedules(sceneId, add, check);
    inspectLighting(def, add, check);
    inspectAudio(sceneId, add, check);
    inspectQuality(sceneId, add, check);

    domains.collision.checks += 1;
    for (const problem of problemsByScene.get(sceneId) ?? []) {
      if (problem.severity === 'HIGH') add('collision', 'blocker', 'placement-high', problem.text);
      else if (problem.severity === 'MEDIUM') add('collision', 'review', 'placement-medium', problem.text);
      else add('collision', 'review', 'placement-low', problem.text);
    }
    add('collision', 'unverified', 'physics-runtime-unverified', 'статический placement audit не заменяет проверку Rapier-коллизий, проходов и застреваний');
    for (const definition of RUNTIME_ACCEPTANCE_CHECKS) {
      check('runtime');
      const evidence = SCENE_RUNTIME_ACCEPTANCE[sceneId]?.[definition.id];
      if (!evidence) {
        add(
          'runtime',
          'unverified',
          'runtime-missing-' + definition.id,
          definition.label + ': нет записи реального прогона на текущем билде',
        );
        continue;
      }

      const evidenceIssues = validateRuntimeAcceptanceEvidence(definition.id, evidence);
      if (evidenceIssues.length > 0) {
        add(
          'runtime',
          'review',
          'runtime-invalid-evidence-' + definition.id,
          definition.label + ': неполная запись — ' + evidenceIssues.join('; '),
        );
      }
      if (evidence.status === 'fail') {
        add(
          'runtime',
          'blocker',
          'runtime-failed-' + definition.id,
          definition.label + ': проверка провалена — ' + (evidence.observedIssues ?? []).join('; '),
        );
      } else if (evidence.status === 'blocked') {
        add(
          'runtime',
          'review',
          'runtime-blocked-' + definition.id,
          definition.label + ': проверка заблокирована — ' + (evidence.observedIssues ?? []).join('; '),
        );
      } else if (evidence.status === 'not_run') {
        add('runtime', 'unverified', 'runtime-not-run-' + definition.id, definition.label + ': прогон не выполнен');
      }
    }

    for (const domain of DOMAINS) domains[domain].status = statusFor(domains[domain]);

    return {
      sceneId,
      name: def.name,
      visualComponent: def.visualComponent,
      visualRoot,
      productionReady: false,
      overallStatus: overallStatus(domains),
      metrics: {
        dimensionsM: [...def.dimensions] as [number, number, number],
        floors: def.floors.length,
        walls: def.walls.length,
        obstacles: def.obstacles.length,
        ceilings: def.ceilings.length,
        doorways: def.doorways.length,
        exits: def.exits.length,
        scenePointLights: def.lights.length,
        triggerZones: TRIGGER_ZONES.filter((zone) => zone.sceneId === sceneId).length,
        triggerZoneProps: assetMetrics.triggerProps,
        staticProps: assetMetrics.staticProps,
        manifestAssets: assetMetrics.manifestAssets,
        interiorAssets: assetMetrics.interiorAssets,
        authoredModelUrls: assetMetrics.authoredModelUrls,
        streetDressingUrls: assetMetrics.streetDressingUrls,
        scheduledNpcIds,
        ownershipEntries: getSceneAssetOwnership(sceneId).length,
      },
      domains,
    };
  });

  const allFindings = [
    ...globalFindings,
    ...scenes.flatMap((scene) => Object.values(scene.domains).flatMap((domain) => domain.findings)),
  ];
  const staticBlockerCount = allFindings.filter((finding) => finding.severity === 'blocker').length;
  const reviewCount = allFindings.filter((finding) => finding.severity === 'review').length;
  const unverifiedCount = allFindings.filter((finding) => finding.severity === 'unverified').length;

  return {
    productionReady: false,
    overallStatus: staticBlockerCount > 0 ? 'blocked' : reviewCount > 0 ? 'needs-review' : 'awaiting-runtime',
    sceneCount: scenes.length,
    staticBlockerCount,
    reviewCount,
    unverifiedCount,
    globalFindings,
    scenes,
  };
}
