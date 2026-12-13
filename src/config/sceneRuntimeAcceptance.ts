import type { SceneId } from '@/config/sceneIds';
import type { QualityPresetId } from '@/engine/graphics/qualityPresets';

export const RUNTIME_ACCEPTANCE_CHECKS = [
  { id: 'desktop_controls', label: 'Управление на ПК' },
  { id: 'mobile_touch', label: 'Сенсорное управление' },
  { id: 'gamepad', label: 'Геймпад' },
  { id: 'scene_transitions', label: 'Входы, выходы и переходы' },
  { id: 'collision_traversal', label: 'Коллизии и проходимость' },
  { id: 'npc_animation', label: 'NPC, анимации и позы' },
  { id: 'asset_streaming', label: 'Загрузка ассетов и повторный вход' },
  { id: 'audio_mix', label: 'Музыка, ambient, SFX и переходы' },
  { id: 'graphics_low', label: 'Графика Low', qualityPreset: 'low' },
  { id: 'graphics_medium', label: 'Графика Medium', qualityPreset: 'medium' },
  { id: 'graphics_high', label: 'Графика High', qualityPreset: 'high' },
  { id: 'graphics_ultra', label: 'Графика Ultra', qualityPreset: 'ultra' },
  { id: 'graphics_auto', label: 'Графика Auto', qualityPreset: 'auto' },
  { id: 'desktop_performance', label: 'Производительность на ПК', requiresMetrics: true },
  { id: 'mobile_performance', label: 'Производительность на мобильном устройстве', requiresMetrics: true },
] as const;

export type RuntimeAcceptanceCheckId = (typeof RUNTIME_ACCEPTANCE_CHECKS)[number]['id'];
export type RuntimeAcceptanceStatus = 'pass' | 'fail' | 'blocked' | 'not_run';

export interface RuntimeAcceptanceEvidence {
  status: RuntimeAcceptanceStatus;
  /** Commit/build that was actually exercised. */
  commitSha: string;
  device: string;
  gpu: string;
  browser: string;
  /** Concrete route or repeatable test path, not just a scene name. */
  route: string;
  testedAt: string;
  qualityPreset?: QualityPresetId;
  averageFps?: number;
  p95FrameMs?: number;
  peakMemoryMb?: number;
  /** Required when the run failed or was blocked. */
  observedIssues?: string[];
  /** Optional link to screenshot, recording, trace or issue. */
  evidenceUrl?: string;
  retestOf?: string;
}

/**
 * Evidence is intentionally empty until somebody has exercised the current
 * build on a real device. Never seed "pass" values from code inspection.
 */
export const SCENE_RUNTIME_ACCEPTANCE: Partial<
  Record<SceneId, Partial<Record<RuntimeAcceptanceCheckId, RuntimeAcceptanceEvidence>>>
> = {};

export function validateRuntimeAcceptanceEvidence(
  checkId: RuntimeAcceptanceCheckId,
  evidence: RuntimeAcceptanceEvidence,
): string[] {
  const issues: string[] = [];
  const definition = RUNTIME_ACCEPTANCE_CHECKS.find((item) => item.id === checkId);

  if (!/^[a-f0-9]{7,40}$/i.test(evidence.commitSha)) {
    issues.push('commitSha должен быть SHA коммита (7–40 hex-символов)');
  }
  if (!evidence.device.trim()) issues.push('не указано устройство');
  if (!evidence.gpu.trim()) issues.push('не указан GPU');
  if (!evidence.browser.trim()) issues.push('не указан браузер');
  if (!evidence.route.trim()) issues.push('не указан проверенный маршрут');
  if (!Number.isFinite(Date.parse(evidence.testedAt))) issues.push('testedAt должен содержать дату и время проверки');

  if (definition && 'qualityPreset' in definition && definition.qualityPreset) {
    if (evidence.qualityPreset !== definition.qualityPreset) {
      issues.push('для ' + checkId + ' требуется qualityPreset=' + definition.qualityPreset);
    }
  }
  if (definition && 'requiresMetrics' in definition && definition.requiresMetrics) {
    if (!Number.isFinite(evidence.averageFps) || (evidence.averageFps ?? 0) <= 0) {
      issues.push('не записан averageFps');
    }
    if (!Number.isFinite(evidence.p95FrameMs) || (evidence.p95FrameMs ?? 0) <= 0) {
      issues.push('не записан p95FrameMs');
    }
    if (!Number.isFinite(evidence.peakMemoryMb) || (evidence.peakMemoryMb ?? 0) <= 0) {
      issues.push('не записан peakMemoryMb');
    }
    if (!evidence.qualityPreset) issues.push('для замера производительности не указан пресет');
  }
  if (
    (evidence.status === 'fail' || evidence.status === 'blocked') &&
    (!evidence.observedIssues || evidence.observedIssues.length === 0)
  ) {
    issues.push('для fail/blocked необходимо описать observedIssues');
  }

  return issues;
}
