import { describe, expect, it } from 'vitest';
import type { SkillSlot } from './SkillRechargeHUD';
import { sanitizeSkillSlots } from './skillSlotData';

const validSlot: SkillSlot = {
  id: 'skill-poem-1',
  name: 'Пробуждение',
  icon: '⚡',
  keyBinding: '1',
  cooldownRemaining: 1500,
  totalCooldown: 5000,
};

describe('sanitizeSkillSlots', () => {
  it('keeps valid slots and removes undefined/null/malformed entries', () => {
    const result = sanitizeSkillSlots([
      validSlot,
      undefined,
      null,
      { id: 'broken', name: 'Broken' },
      { ...validSlot, id: 'bad-ready', isReady: 'yes' },
      { ...validSlot, id: 'bad-cooldown', cooldownRemaining: Number.NaN },
    ]);

    expect(result.slots).toEqual([validSlot]);
    expect(result.invalidCount).toBe(5);
  });

  it('counts holes in sparse arrays instead of passing them to child components', () => {
    const sparse = new Array<SkillSlot | undefined>(3);
    sparse[1] = validSlot;

    const result = sanitizeSkillSlots(sparse);

    expect(result.slots).toEqual([validSlot]);
    expect(result.invalidCount).toBe(2);
  });

  it('returns an empty result for absent or non-array input', () => {
    expect(sanitizeSkillSlots(undefined)).toEqual({ slots: [], invalidCount: 0 });
    expect(sanitizeSkillSlots(null)).toEqual({ slots: [], invalidCount: 0 });
    expect(sanitizeSkillSlots({ length: 1 })).toEqual({ slots: [], invalidCount: 1 });
  });
});
