import { describe, expect, it } from 'vitest';
import { QUEST_DEFINITIONS } from '@/data/quests';
import { TRIGGER_ZONES } from '@/data/triggerZones';

describe('Act I morning ritual terminal objective', () => {
  it('can be completed by examining the physical room terminal', () => {
    const quest = QUEST_DEFINITIONS.find((entry) => entry.id === 'morning_ritual');
    const objective = quest?.objectives.find((entry) => entry.id === 'ritual_terminal');
    const terminal = TRIGGER_ZONES.find((zone) => zone.id === 'room_terminal');

    expect(objective).toMatchObject({
      type: 'flag_set',
      target: 'morning_ritual_terminal',
    });
    expect(terminal?.effects).toEqual(expect.arrayContaining([
      expect.objectContaining({
        type: 'setFlag',
        flag: 'morning_ritual_terminal',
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
