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

  it('links the bathroom tap repair to an optional objective, not the required morning route', () => {
    const quest = QUEST_DEFINITIONS.find((entry) => entry.id === 'morning_ritual');
    const objective = quest?.objectives.find((entry) => entry.id === 'ritual_bathroom_tap');
    const tap = TRIGGER_ZONES.find((zone) => zone.id === 'bathroom_tap');

    expect(objective).toMatchObject({
      type: 'flag_set',
      target: 'bathroom_tap_fixed',
      optional: true,
    });
    expect(tap?.effects).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'setFlag', flag: 'bathroom_tap_fixed', flagValue: true }),
    ]));
    expect(quest?.objectives.filter((entry) => entry.optional !== true)).toHaveLength(6);
  });
});
