import { describe, expect, it } from 'vitest';
import { TRIGGER_ZONES } from '@/data/triggerZones';
import { EXPLORATION_DIALOGUE_NODES } from '@/data/explorationDialogueNodes';
import { STORY_NODES_SCENE_EXPLORE_HUBS } from '@/data/story/sceneExploreHubs';
import { ACT1_STRUCTURE } from '@/data/story/structures/act1.structure';
import { STORY_NODES_ACT1_CAFE_OFFICE } from '@/data/story/act1ExtendedCafeOffice';
import { STORY_NODES_ACT1_OFFICE_AFTERMATH } from '@/data/story/act1ExtendedOfficeAftermath';
import { EXPLORATION_DIALOGUE_NODES as DIALOGUES } from '@/data/explorationDialogueNodes';

describe('Act 1 office diagnosis flow', () => {
  const zone = (id: string) => TRIGGER_ZONES.find((entry) => entry.id === id);

  it('starts diagnosis from the incident quest without granting the decoded poem early', () => {
    const terminal = zone('office_terminal');
    expect(terminal?.linkedQuestId).toBe('incident_scroll_4729');
    expect(terminal?.hiddenWhenFlag).toBe('started_decryption');
    expect(terminal?.effects).toEqual([
      { type: 'setFlag', flag: 'accessed_terminal', flagValue: true },
    ]);
  });

  it('exposes the codebreaker only after diagnosis starts and the decoded poem only after success', () => {
    const codebreaker = zone('office_codebreaker_terminal');
    expect(codebreaker?.requiredFlag).toBe('started_decryption');
    expect(codebreaker?.hiddenWhenFlag).toBe('codebreaker_solved');
    expect(codebreaker?.linkedMinigame).toBe('codebreaker');
    expect(codebreaker?.linkedQuestId).toBe('incident_scroll_4729');

    const decoded = zone('office_decoded_poem_terminal');
    expect(decoded?.requiredFlag).toBe('codebreaker_solved');
    expect(decoded?.hiddenWhenFlag).toBe('found_first_poem');
    expect(decoded?.linkedStoryNodeId).toBe('fix_success');
    expect(decoded?.linkedQuestId).toBe('incident_scroll_4729');
  });

  it('returns to the office hub after starting decryption, not straight to success', () => {
    const start = ACT1_STRUCTURE.start_diagnosis;
    expect(start.choices.find((choice) => choice.goldenPath)?.next).toBe('office_explore_mode');

    const hub = STORY_NODES_SCENE_EXPLORE_HUBS.office_explore_mode;
    const continueChoice = hub.choices.find((choice) => choice.next === 'start_diagnosis');
    expect(continueChoice?.condition).toEqual({ missingFlag: 'started_decryption' });
  });

  it('requires the real Vault bash interaction before revealing the archived poem', () => {
    const whisper = STORY_NODES_ACT1_OFFICE_AFTERMATH.office_colleague_vault_whisper;
    const direct = whisper.choices.find((choice) => choice.text.includes('Сразу к терминалу'));
    expect(direct?.next).toBe('office_explore_mode');
    expect(direct?.effects).toContainEqual({ type: 'setFlag', flag: 'vault_access_granted', flagValue: true });

    const approach = zone('office_vault_bash_terminal');
    expect(approach?.requiredFlag).toBe('vault_access_granted');
    expect(approach?.hiddenWhenFlag).toBe('vault_terminal_accessed');
    expect(approach?.linkedDialogueNodeId).toBe('explore_office_vault_bash');
    expect(approach?.linkedMinigame).toBeUndefined();

    const bash = zone('office_vault_bash_minigame');
    expect(bash?.requiredFlag).toBe('vault_terminal_accessed');
    expect(bash?.hiddenWhenFlag).toBe('bash_terminal_solved');
    expect(bash?.linkedMinigame).toBe('bash_terminal');

    const archive = zone('office_vault_archive_read');
    expect(archive?.requiredFlag).toBe('bash_terminal_solved');
    expect(archive?.linkedDialogueNodeId).toBe('explore_office_vault_archive');

    expect(DIALOGUES.explore_office_vault_bash.choices[0]?.effects).toContainEqual({
      type: 'setFlag',
      flag: 'vault_terminal_accessed',
      flagValue: true,
    });
  });

  it('keeps the chip arrival beat separate from bulletin and colleague objectives', () => {
    const arrival = STORY_NODES_ACT1_CAFE_OFFICE.office_lobby_arrival;
    expect(arrival.effects).toContainEqual({ type: 'setFlag', flag: 'chip_office_resonance', flagValue: true });
    expect(arrival.effects).not.toContainEqual({ type: 'setFlag', flag: 'incident_bulletin_read', flagValue: true });
    expect(arrival.effects).not.toContainEqual({ type: 'setFlag', flag: 'lobby_colleague_noticed', flagValue: true });

    const bulletin = zone('office_lobby_bulletin');
    expect(bulletin?.effects).toContainEqual({ type: 'setFlag', flag: 'incident_bulletin_read', flagValue: true });
    expect(bulletin?.effects).not.toContainEqual({ type: 'setFlag', flag: 'chip_office_resonance', flagValue: true });
    expect(bulletin?.linkedStoryNodeId).toBeUndefined();

    const colleague = zone('office_colleague_desk');
    expect(colleague?.effects).toContainEqual({ type: 'setFlag', flag: 'lobby_colleague_noticed', flagValue: true });
  });

  it('does not charge the diagnosis cost twice in the exploration dialogue and story node', () => {
    const dialogue = EXPLORATION_DIALOGUE_NODES.explore_start_diagnosis;
    const begin = dialogue.choices.find((choice) => choice.text.includes('Открыть протокол'));
    expect(begin?.effects).toEqual([{ type: 'visitStoryNode', nodeId: 'start_diagnosis' }]);
  });
});
