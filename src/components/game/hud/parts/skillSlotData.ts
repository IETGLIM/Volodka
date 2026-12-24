import type { SkillSlot } from './SkillRechargeHUD';

export interface SkillSlotSanitizationResult {
  slots: SkillSlot[];
  invalidCount: number;
}

function isSkillSlot(value: unknown): value is SkillSlot {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const slot = value as Record<string, unknown>;
  return (
    typeof slot.id === 'string'
    && slot.id.length > 0
    && typeof slot.name === 'string'
    && typeof slot.keyBinding === 'string'
    && typeof slot.cooldownRemaining === 'number'
    && Number.isFinite(slot.cooldownRemaining)
    && typeof slot.totalCooldown === 'number'
    && Number.isFinite(slot.totalCooldown)
    && (slot.isActive === undefined || typeof slot.isActive === 'boolean')
    && (slot.isReady === undefined || typeof slot.isReady === 'boolean')
  );
}

/**
 * Runtime state can cross persistence, adapters and scene lifecycles even
 * though SkillRechargeHUD's public type is SkillSlot[]. Keep malformed or
 * sparse entries out of React child rendering rather than crashing the HUD.
 */
export function sanitizeSkillSlots(value: unknown): SkillSlotSanitizationResult {
  if (value == null) {
    return { slots: [], invalidCount: 0 };
  }

  if (!Array.isArray(value)) {
    return { slots: [], invalidCount: 1 };
  }

  const slots: SkillSlot[] = [];
  let invalidCount = 0;

  // for...of deliberately visits sparse array holes as undefined values.
  for (const candidate of value as unknown[]) {
    if (isSkillSlot(candidate)) {
      slots.push(candidate);
    } else {
      invalidCount += 1;
    }
  }

  return { slots, invalidCount };
}
