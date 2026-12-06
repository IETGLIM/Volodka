import { describe, expect, it } from 'vitest';
import { STORY_NODES_ACT1_OFFICE_AFTERMATH } from '@/data/story/act1ExtendedOfficeAftermath';

describe('Act 1 Friday-to-Albert bridge', () => {
  it('keeps Albert available through the scene and completes the bridge on the player's choice', () => {
    const bridge = STORY_NODES_ACT1_OFFICE_AFTERMATH.cafe_albert_friday_bridge;

    expect(bridge.effects).not.toContainEqual({
      type: 'setFlag',
      flag: 'friday_albert_bridge_heard',
      flagValue: true,
    });
    expect(bridge.choices).toHaveLength(3);
    for (const choice of bridge.choices) {
      expect(choice.effects).toContainEqual({
        type: 'setFlag',
        flag: 'friday_albert_bridge_heard',
        flagValue: true,
      });
    }
  });
});
