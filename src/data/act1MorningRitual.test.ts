import { describe, expect, it } from 'vitest';
import { QUEST_DEFINITIONS } from '@/data/quests';
import { TRIGGER_ZONES } from '@/data/triggerZones';

describe('Act I morning ritual terminal objective', () => {
  it('can be completed by examining either the physical terminal or the desk', () => {
    const quest = QUEST_DEFINITIONS.find((entry) => entry.id === 'morning_ritual');
    const objective = quest?.objectives.find((entry) => entry.id === 'ritual_terminal');
    const terminal = TRIGGER_ZONES.find((zone) => zone.id === 'room_terminal');
    const desk = TRIGGER_ZONES.find((zone) => zone.id === 'room_desk');

    expect(objective).toMatchObject({
      type: 'flag_set',
      target: 'morning_ritual_terminal',
    });
    for (const zone of [terminal, desk]) {
      expect(zone?.effects).toEqual(expect.arrayContaining([
        expect.objectContaining({
          type: 'setFlag',
          flag: 'morning_ritual_terminal',
          flagValue: true,
        }),
      ]));
    }
    expect(desk?.effects).toEqual(expect.arrayContaining([
      expect.objectContaining({
        type: 'setFlag',
        flag: 'interacted_desk',
        flagValue: true,
      }),
    ]));
    expect(TRIGGER_ZONES.find((zone) => zone.id === 'room_bookshelf')?.effects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'triggerQuest', questId: 'morning_ritual' }),
      ]),
    );
  });
});
