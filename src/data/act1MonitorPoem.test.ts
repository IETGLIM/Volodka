import { describe, expect, it } from 'vitest';
import { isTriggerZoneAvailable, TRIGGER_ZONES } from '@/data/triggerZones';
import { STORY_NODES } from '@/data/story';

describe('Act I monitor poem interaction', () => {
  const monitor = TRIGGER_ZONES.find((zone) => zone.id === 'room_monitor_poem');
  const story = STORY_NODES.terminal_boot_poem;

  it('hands the overlapping E interaction from the desk to the monitor after examination', () => {
    const desk = TRIGGER_ZONES.find((zone) => zone.id === 'room_desk');
    expect(desk).toBeDefined();
    expect(monitor).toBeDefined();

    // Before examination, only the desk is available. Afterwards its broad
    // volume is retired and the monitor becomes the sole valid target.
    expect(isTriggerZoneAvailable(desk!, {}, 1)).toBe(true);
    expect(isTriggerZoneAvailable(monitor!, {}, 1)).toBe(false);
    expect(isTriggerZoneAvailable(desk!, { interacted_desk: true }, 1)).toBe(false);
    expect(isTriggerZoneAvailable(monitor!, { interacted_desk: true }, 1)).toBe(true);
  });

  it('does not consume or hide the monitor before its story choice', () => {
    expect(monitor).toBeDefined();
    expect(monitor?.hiddenWhenFlag).toBe('terminal_poem_read');
    expect(monitor?.isOneTime).toBe(true);
    expect(monitor?.effects?.some(
      (effect) => effect.type === 'setFlag' && effect.flag === 'terminal_poem_read',
    )).toBe(false);
  });

  it('marks the monitor read only after the player chooses how to handle the poem', () => {
    expect(story).toBeDefined();
    for (const choice of story.choices) {
      expect(choice.effects).toEqual(expect.arrayContaining([
        expect.objectContaining({
          type: 'setFlag',
          flag: 'terminal_poem_read',
          flagValue: true,
        }),
      ]));
    }
    expect(story.choices[0]?.effects).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'collectPoem', poemId: 'poem_2' }),
    ]));
  });
});
