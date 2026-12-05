import { describe, expect, it } from 'vitest';
import { EXPLORATION_DIALOGUE_NODES } from '@/data/explorationDialogueNodes';
import { TRIGGER_ZONES } from '@/data/triggerZones';

describe('Act I bookshelf poem choice', () => {
  const bookshelf = TRIGGER_ZONES.find((zone) => zone.id === 'room_bookshelf');
  const dialogue = EXPLORATION_DIALOGUE_NODES.explore_room_bookshelf;

  it('does not collect poem_2 before the player makes the bookshelf choice', () => {
    expect(bookshelf).toBeDefined();
    expect(
      bookshelf?.effects?.some(
        (effect) => effect.type === 'collectPoem' && effect.poemId === 'poem_2',
      ),
    ).toBe(false);
  });

  it('keeps the explicit collect-poem choice available while poem_2 is missing', () => {
    const collectChoice = dialogue.choices.find(
      (choice) =>
        choice.condition?.missingPoem === 'poem_2' &&
        choice.effects?.some(
          (effect) => effect.type === 'collectPoem' && effect.poemId === 'poem_2',
        ),
    );

    expect(collectChoice).toBeDefined();
  });

  it('still introduces the morning ritual when the bookshelf is examined', () => {
    expect(
      bookshelf?.effects?.some(
        (effect) => effect.type === 'triggerQuest' && effect.questId === 'morning_ritual',
      ),
    ).toBe(true);
  });
});
