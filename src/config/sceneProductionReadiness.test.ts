import { describe, expect, it } from 'vitest';
import { SCENE_IDS } from '@/config/sceneIds';
import { SCENE_DEFINITIONS } from '@/config/sceneDefinitions';
import { getSceneAuthoredModelUrls } from '@/config/sceneAuthoredModelUrls';
import { getSceneStreetDressingUrls } from '@/config/streetDressingGpuUrls';
import { validateContentPipeline } from '@/shared/validation/contentPipelineValidator';
import {
  inspectSceneNavigationContract,
  runSceneProductionReadinessAudit,
} from '@/config/sceneProductionReadiness';
import { validateRuntimeAcceptanceEvidence } from '@/config/sceneRuntimeAcceptance';
import type { RuntimeAcceptanceEvidence } from '@/config/sceneRuntimeAcceptance';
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

  it('validates every referenced local GLB container instead of checking only its magic bytes', () => {
    const report = runSceneProductionReadinessAudit();
    const allFindings = [
      ...report.globalFindings,
      ...report.scenes.flatMap((scene) =>
        Object.values(scene.domains).flatMap((domain) => domain.findings),
      ),
    ];
    const invalidGlbs = allFindings.filter((finding) =>
      (finding.code === 'invalid-asset-file' || finding.code === 'missing-asset-file') &&
      /\\.glb(?:[?#\\s]|$)/i.test(finding.message),
    );

    expect(invalidGlbs).toEqual([]);
  });

  it('audits directly mounted authored model URLs that bypass prop and manifest registries', () => {
    const report = runSceneProductionReadinessAudit();
    const room = report.scenes.find((scene) => scene.sceneId === 'volodka_room');
    const authoredUrls = getSceneAuthoredModelUrls('volodka_room');

    expect(authoredUrls.length).toBeGreaterThan(0);
    expect(room?.metrics.authoredModelUrls).toBe(authoredUrls.length);
  });

  it('audits direct procedural AAA GLBs and the canonical street/plaza GLB collections', () => {
    const report = runSceneProductionReadinessAudit();

    const proceduralUrls = getSceneAuthoredModelUrls('procedural_aaa');
    const procedural = report.scenes.find((scene) => scene.sceneId === 'procedural_aaa');
    expect(proceduralUrls.length).toBeGreaterThan(0);
    expect(procedural?.metrics.authoredModelUrls).toBe(proceduralUrls.length);

    for (const sceneId of ['street_night', 'city_square'] as const) {
      const streetUrls = getSceneStreetDressingUrls(sceneId);
      const record = report.scenes.find((scene) => scene.sceneId === sceneId);

      expect(streetUrls.length, sceneId + ' street/plaza GLB registry').toBeGreaterThan(0);
      expect(record?.metrics.streetDressingUrls, sceneId + ' audited street GLB count').toBe(streetUrls.length);
    }

    // office_day's authored desk branch is deliberately disabled by shell ownership.
    expect(getSceneAuthoredModelUrls('office_day')).toEqual([]);
  });

  it('includes the complete content-pipeline cross-reference report as global findings', () => {
    const content = validateContentPipeline();
    const report = runSceneProductionReadinessAudit();
    const findings = report.globalFindings.filter((finding) =>
      finding.code.startsWith('content-pipeline-'),
    );

    expect(findings).toHaveLength(content.issues.length);
    expect(findings).toEqual(content.issues.map((contentIssue) => ({
      domain: 'global',
      severity: contentIssue.severity === 'error' ? 'blocker' : 'review',
      code: 'content-pipeline-' + contentIssue.category,
      message: contentIssue.path + ': ' + contentIssue.message,
    })));
  });

  it('keeps corridor point-light ownership in the visual: no duplicate scene-config lamps', () => {
    expect(SCENE_DEFINITIONS.volodka_corridor.lights).toEqual([]);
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
      'volodka_room', definition, new Set(['volodka_room', 'volodka_corridor']), SCENE_DEFINITIONS,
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
      'volodka_room', definition, new Set(['volodka_room', 'volodka_corridor']), SCENE_DEFINITIONS,
    );
    expect(findings.some((finding) => finding.code === 'exit-doorway-position-drift')).toBe(true);
  });

  it('blocks exit triggers placed outside the source scene bounds', () => {
    const definition = {
      dimensions: [6, 3, 8],
      doorways: [],
      exits: [{
        id: 'leave', targetScene: 'volodka_corridor', position: [3.1, 1, 0],
        spawnPosition: [0, 0, 1], spawnRotation: 0, label: 'Exit',
      }],
    } as unknown as Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
    const findings = inspectSceneNavigationContract(
      'volodka_room', definition, new Set(['volodka_room', 'volodka_corridor']), SCENE_DEFINITIONS,
    );
    expect(findings.some((finding) => finding.code === 'exit-trigger-out-of-bounds' && finding.severity === 'blocker')).toBe(true);
  });


  it('blocks an exit whose arrival point is outside the target scene bounds', () => {
    const definition = {
      dimensions: [6, 3, 8.4],
      doorways: [{ id: 'front-door', position: [0, 1, 4], width: 1, height: 2 }],
      exits: [{
        id: 'leave', targetScene: 'volodka_corridor', position: [0, 1, 4],
        spawnPosition: [3.1, 0, 0], spawnRotation: 0, label: 'Exit', doorwayId: 'front-door',
      }],
    } as unknown as Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
    const findings = inspectSceneNavigationContract(
      'volodka_room',
      definition,
      new Set(['volodka_room', 'volodka_corridor']),
      SCENE_DEFINITIONS,
    );
    expect(findings.some((finding) =>
      finding.code === 'exit-spawn-out-of-target-bounds' && finding.severity === 'blocker',
    )).toBe(true);
  });

  it('allows an exit arrival point inside the target scene bounds', () => {
    const definition = {
      dimensions: [6, 3, 8.4],
      doorways: [{ id: 'front-door', position: [0, 1, 4], width: 1, height: 2 }],
      exits: [{
        id: 'leave', targetScene: 'volodka_corridor', position: [0, 1, 4],
        spawnPosition: [0, 0, 4], spawnRotation: 0, label: 'Exit', doorwayId: 'front-door',
      }],
    } as unknown as Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
    const findings = inspectSceneNavigationContract(
      'volodka_room',
      definition,
      new Set(['volodka_room', 'volodka_corridor']),
      SCENE_DEFINITIONS,
    );
    expect(findings.some((finding) => finding.code === 'exit-spawn-out-of-target-bounds')).toBe(false);
  });

  it('allows a declared scripted portal without physical doorway geometry', () => {
    const definition = {
      dimensions: [50, 4, 50],
      doorways: [],
      exits: [{
        id: 'dream_to_room',
        targetScene: 'volodka_room',
        position: [0, 1, 0],
        spawnPosition: [0, 0, 2],
        spawnRotation: 0,
        label: 'Wake up',
        connectionType: 'portal',
      }],
    } as unknown as Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
    const findings = inspectSceneNavigationContract(
      'sleep_dream',
      definition,
      new Set(['sleep_dream', 'volodka_room']),
      SCENE_DEFINITIONS,
    );
    expect(findings).toEqual([]);
  });

  it('blocks a declared physical doorway exit without its doorway reference', () => {
    const definition = {
      dimensions: [6, 3, 8.4],
      doorways: [],
      exits: [{
        id: 'leave',
        targetScene: 'volodka_corridor',
        position: [0, 1, 4],
        spawnPosition: [0, 0, 1],
        spawnRotation: 0,
        label: 'Exit',
        connectionType: 'doorway',
      }],
    } as unknown as Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
    const findings = inspectSceneNavigationContract(
      'volodka_room',
      definition,
      new Set(['volodka_room', 'volodka_corridor']),
      SCENE_DEFINITIONS,
    );
    expect(findings.some((finding) =>
      finding.code === 'missing-doorway-link' && finding.severity === 'blocker',
    )).toBe(true);
  });

  it('blocks a portal that is incorrectly linked to physical doorway geometry', () => {
    const definition = {
      dimensions: [6, 3, 8.4],
      doorways: [{ id: 'door', position: [0, 1, 4], width: 1, height: 2 }],
      exits: [{
        id: 'portal',
        targetScene: 'volodka_corridor',
        position: [0, 1, 4],
        spawnPosition: [0, 0, 1],
        spawnRotation: 0,
        label: 'Portal',
        connectionType: 'portal',
        doorwayId: 'door',
      }],
    } as unknown as Pick<SceneDefinition, 'dimensions' | 'doorways' | 'exits'>;
    const findings = inspectSceneNavigationContract(
      'volodka_room',
      definition,
      new Set(['volodka_room', 'volodka_corridor']),
      SCENE_DEFINITIONS,
    );
    expect(findings.some((finding) =>
      finding.code === 'portal-has-doorway-link' && finding.severity === 'blocker',
    )).toBe(true);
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
      'volodka_room', definition, new Set(['volodka_room', 'volodka_corridor']), SCENE_DEFINITIONS,
    );
    expect(findings.some((finding) => finding.code === 'unlinked-exit' && finding.severity === 'review')).toBe(true);
    expect(findings.some((finding) => finding.severity === 'blocker')).toBe(false);
  });
  it('requires real device/build details and measured frame-time/memory for performance evidence', () => {
    const incomplete: RuntimeAcceptanceEvidence = {
      status: 'pass',
      commitSha: 'not-a-sha',
      device: 'Desktop',
      gpu: '',
      browser: 'Chrome',
      route: 'volodka_room → volodka_corridor',
      testedAt: 'not-a-date',
      qualityPreset: 'auto',
    };
    const issues = validateRuntimeAcceptanceEvidence('mobile_performance', incomplete);
    expect(issues).toEqual(expect.arrayContaining([
      'commitSha должен быть SHA коммита (7–40 hex-символов)',
      'не указан GPU',
      'testedAt должен содержать дату и время проверки',
      'не записан averageFps',
      'не записан p95FrameMs',
      'не записан peakMemoryMb',
    ]));
  });

  it('requires the exact quality tier for visual acceptance evidence', () => {
    const evidence: RuntimeAcceptanceEvidence = {
      status: 'pass',
      commitSha: '56f74ce6b0a105a',
      device: 'Desktop',
      gpu: 'GPU model',
      browser: 'Chrome',
      route: 'volodka_room',
      testedAt: '2026-12-13T20:00:00Z',
      qualityPreset: 'high',
    };
    expect(validateRuntimeAcceptanceEvidence('graphics_low', evidence)).toContain(
      'для graphics_low требуется qualityPreset=low',
    );
  });

});