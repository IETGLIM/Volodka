import { describe, expect, it } from 'vitest';
import { STORY_NODES_ACT1_CAFE_OFFICE } from '@/data/story/act1ExtendedCafeOffice';
import { GOLDEN_PATH_BRANCH_HINTS } from '@/data/goldenPath';
import { NPC_DEFINITIONS } from '@/data/npcDefinitions';
import { EXPANDED_NPCS } from '@/data/expandedNPCs';
import { ACT1_STRUCTURE } from '@/data/story/structures/act1.structure';

const npcIds = new Set([...NPC_DEFINITIONS, ...EXPANDED_NPCS].map((n) => n.id));

describe('Act 1 cafe/office extended story nodes', () => {
  it('cafe_backroom_peek has a11y metadata and balanced direct path', () => {
    const node = STORY_NODES_ACT1_CAFE_OFFICE.cafe_backroom_peek;
    expect(node.contextNote).toContain('подсобке');
    expect(node.accessibilityAnnounce).toBeTruthy();
    expect(node.ambientSound).toContain('backroom');

    const explore = node.choices.find((c) => c.text.includes('Запомнить'));
    expect(explore?.effects).toContainEqual({ type: 'collectPoem', poemId: 'poem_7' });

    const direct = node.choices.find((c) => c.text.includes('баристе'));
    expect(direct?.effects).toContainEqual({ type: 'addStat', stat: 'stress', value: -2 });
  });

  it('office_vault_archive has karma variants, autosave, and revisit guard', () => {
    const node = STORY_NODES_ACT1_CAFE_OFFICE.office_vault_archive;
    expect(node.textVariants?.highKarma).toContain('правильно');
    expect(node.textVariants?.lowKarma).toContain('следят');
    expect(node.karmaThresholds).toEqual({ high: 65, low: 30 });
    expect(node.autoSave).toBe(true);
    expect(node.condition).toEqual({ missingFlag: 'vault_backup_archived' });
  });

  it('office_incident_debrief gates empathy and persuasion branches', () => {
    const node = STORY_NODES_ACT1_CAFE_OFFICE.office_incident_debrief;
    const empathy = node.choices.find((c) => c.condition?.minSkill?.empathy === 2);
    const persuasion = node.choices.find((c) => c.condition?.minSkill?.persuasion === 2);
    expect(empathy?.effects).toContainEqual({
      type: 'setFlag',
      flag: 'alexander_empathy_debrief',
      flagValue: true,
    });
    expect(persuasion?.effects).toContainEqual({
      type: 'discoverLore',
      loreId: 'lore_incident_4729',
    });
  });

  it('office_server_pulse triggers night_shift_mystery', () => {
    const node = STORY_NODES_ACT1_CAFE_OFFICE.office_server_pulse;
    for (const choice of node.choices) {
      expect(choice.effects).toContainEqual({ type: 'triggerQuest', questId: 'night_shift_mystery' });
    }
  });

  it('references valid NPC ids', () => {
    const referenced = ['cafe_barista', 'sergey', 'office_alexander'] as const;
    for (const id of referenced) {
      expect(npcIds.has(id), id).toBe(true);
    }
  });

  it('nodes with guidance have golden path branch hints', () => {
    const ids = [
      'cafe_barista_victoria_whisper',
      'cafe_chip_resonance',
      'cafe_guild_clearance',
      'office_lobby_arrival',
      'office_lobby_arrival_without_chip',
      'cafe_guild_clearance_without_chip',
      'cafe_special_coffee',
      'cafe_backroom_peek',
      'office_incident_debrief',
      'office_server_pulse',
      'office_vault_archive',
    ] as const;
    for (const id of ids) {
      expect(
        STORY_NODES_ACT1_CAFE_OFFICE[id]?.guidanceHint || GOLDEN_PATH_BRANCH_HINTS[id],
        id,
      ).toBeTruthy();
    }
  });

  it('only grants chip clearance after the Maria chip was accepted', () => {
    const node = STORY_NODES_ACT1_CAFE_OFFICE.cafe_chip_resonance;
    const withChip = node.choices.find((c) => c.next === 'cafe_guild_clearance');
    const withoutChip = node.choices.find((c) => c.next === 'cafe_guild_clearance_without_chip');

    expect(withChip?.goldenPath).toBe(true);
    expect(withChip?.condition).toEqual({ flag: 'accepted_maria_chip' });
    expect(withChip?.effects).toContainEqual({ type: 'setFlag', flag: 'chip_cafe_returned', flagValue: true });
    expect(withChip?.effects).toContainEqual({ type: 'setFlag', flag: 'barista_chip_resonance', flagValue: true });
    expect(withChip?.effects).toContainEqual({ type: 'triggerQuest', questId: 'chip_cafe_clearance' });
    expect(withoutChip?.condition).toEqual({ missingFlag: 'accepted_maria_chip' });
    expect(withoutChip?.effects).not.toContainEqual({ type: 'setFlag', flag: 'chip_cafe_returned', flagValue: true });
    expect(node.effects).not.toContainEqual({ type: 'setFlag', flag: 'chip_cafe_returned', flagValue: true });
  });

  it('keeps the no-chip route playable without fabricating chip resonance', () => {
    const noChip = STORY_NODES_ACT1_CAFE_OFFICE.cafe_guild_clearance_without_chip;
    expect(noChip.choices.find((choice) => choice.goldenPath)?.next).toBe('office_lobby_arrival_without_chip');

    const arrival = STORY_NODES_ACT1_CAFE_OFFICE.office_lobby_arrival_without_chip;
    expect(arrival.effects).toContainEqual({ type: 'triggerQuest', questId: 'incident_scroll_4729' });
    expect(arrival.effects).toContainEqual({ type: 'setFlag', flag: 'guild_summons_received', flagValue: true });
    expect(arrival.effects).not.toContainEqual({ type: 'setFlag', flag: 'chip_office_resonance', flagValue: true });
    expect(STORY_NODES_ACT1_CAFE_OFFICE.office_lobby_arrival.effects).not.toContainEqual({
      type: 'setFlag',
      flag: 'chip_cafe_returned',
      flagValue: true,
    });
  });

  it('does not start chip clearance merely by speaking to the barista', () => {
    const barista = ACT1_STRUCTURE.cafe_barista;
    const resonance = barista.choices.find((choice) => choice.next === 'cafe_chip_resonance');
    expect(resonance?.effects).not.toContainEqual({ type: 'setFlag', flag: 'chip_cafe_returned', flagValue: true });
    expect(resonance?.effects).not.toContainEqual({ type: 'triggerQuest', questId: 'chip_cafe_clearance' });
  });

  it('special coffee preserves separate chip and no-chip office routes', () => {
    const node = STORY_NODES_ACT1_CAFE_OFFICE.cafe_special_coffee;
    const withChip = node.choices.find((choice) => choice.condition?.flag === 'accepted_maria_chip');
    const withoutChip = node.choices.find((choice) => choice.condition?.missingFlag === 'accepted_maria_chip');

    expect(withChip?.next).toBe('office_lobby_arrival');
    expect(withChip?.effects).toContainEqual({ type: 'triggerQuest', questId: 'chip_cafe_clearance' });
    expect(withoutChip?.next).toBe('office_lobby_arrival_without_chip');
    expect(withoutChip?.effects).not.toContainEqual({ type: 'setFlag', flag: 'chip_cafe_returned', flagValue: true });
  });

  it('barista whisper office shortcut preserves the actual chip state', () => {
    const node = STORY_NODES_ACT1_CAFE_OFFICE.cafe_barista_victoria_whisper;
    const withChip = node.choices.find((choice) => choice.condition?.flag === 'accepted_maria_chip');
    const withoutChip = node.choices.find((choice) => choice.condition?.missingFlag === 'accepted_maria_chip');

    expect(withChip?.next).toBe('office_lobby_arrival');
    expect(withoutChip?.next).toBe('office_lobby_arrival_without_chip');
  });

  it('office_lobby_arrival auto-progresses clearance flags and side watch', () => {
    const node = STORY_NODES_ACT1_CAFE_OFFICE.office_lobby_arrival;
    expect(node.effects).toContainEqual({
      type: 'triggerQuest',
      questId: 'office_lobby_watch',
    });
    expect(node.effects).toContainEqual({
      type: 'setFlag',
      flag: 'guild_summons_received',
      flagValue: true,
    });
    expect(node.choices.find((c) => c.goldenPath)?.next).toBe('office_alexander');
  });
});
