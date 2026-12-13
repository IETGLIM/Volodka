import { describe, expect, it } from 'vitest';
import { SCENE_IDS } from '@/config/sceneIds';
import {
  inspectSceneNavigationContract,
  runSceneProductionReadinessAudit,
} from '@/config/sceneProductionReadiness';
import type { SceneDefinition } from '@/shared/types/sceneDefinition';

describe('scene production readiness audit', () => {
  it('covers all registered locations and never infers runtime readiness', () => {
    const report = runSceneProductionReadinessAudit();
    expect(report.sceneCount).toBe(SCENE_IDS.length);
    expect(report.scenes.map((scene) => scene.sceneId).sort()).toEqual([...SCENE_IDS].sort());
    expect(report.productionReady).toBe(false);
    expect(report.scenes.every((scene) => scene.productionReady === false)).toBe(true);
    expect(report.scenes.every((scene) => scene.domains.runtime.status === 'unverified')).toBe(true);
  });

  it('blocks an exit with a broken doorway reference', () => {
    const definition = {
      dimensions: [6, 3, 8],
      doorways: [{ id: 'front-door', position: [0, 1, 4], width: 1, height: 2 }],
      exits: [{
        id: 'leave', targetScene: 'volodka_corridor', position: [0, 1, 4],
        spawnPosition: [0, 0, 1], spawnRotation: 0, label: 'Exit', doorwayId: 'missing-door',
      }],
    } as unknown as Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
    const findings = inspectSceneNavigationContract(
      'volodka_room', definition, new Set(['volodka_room', 'volodka_corridor']),
    );
    expect(findings.some((finding) => finding.code === 'broken-doorway-link' && finding.severity === 'blocker')).toBe(true);
  });

  it('blocks position drift between an exit trigger and its doorway', () => {
    const definition = {
      dimensions: [6, 3, 8],
      doorways: [{ id: 'front-door', position: [0, 1, 4], width: 1, height: 2 }],
      exits: [{
        id: 'leave', targetScene: 'volodka_corridor', position: [0.5, 1, 4],
        spawnPosition: [0, 0, 1], spawnRotation: 0, label: 'Exit', doorwayId: 'front-door',
      }],
    } as unknown as Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
    const findings = inspectSceneNavigationContract(
      'volodka_room', definition, new Set(['volodka_room', 'volodka_corridor']),
    );
    expect(findings.some((finding) => finding.code === 'exit-doorway-position-drift')).toBe(true);
  });

  it('marks old exits without explicit doorway links for review instead of a false blocker', () => {
    const definition = {
      dimensions: [6, 3, 8], doorways: [],
      exits: [{
        id: 'leave', targetScene: 'volodka_corridor', position: [0, 1, 4],
        spawnPosition: [0, 0, 1], spawnRotation: 0, label: 'Exit',
      }],
    } as unknown as Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
    const findings = inspectSceneNavigationContract(
      'volodka_room', definition, new Set(['volodka_room', 'volodka_corridor']),
    );
    expect(findings.some((finding) => finding.code === 'unlinked-exit' && finding.severity === 'review')).toBe(true);
    expect(findings.some((finding) => finding.severity === 'blocker')).toBe(false);
  });
});
