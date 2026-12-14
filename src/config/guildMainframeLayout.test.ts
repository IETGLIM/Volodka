import { describe, expect, it } from 'vitest';
import { TRIGGER_ZONES } from '@/data/triggerZones';
import { GUILD_MAINFRAME_CABLE_TRAY } from './guildMainframeLayout';

describe('Guild Mainframe cable-tray interaction placement', () => {
  it('anchors the examine zone to the visible tray geometry', () => {
    const zone = TRIGGER_ZONES.find((candidate) => candidate.id === 'ws23b_gm_cable_conduit');

    expect(zone).toBeDefined();
    expect(zone?.sceneId).toBe('guild_mainframe');
    expect(zone?.position).toEqual(GUILD_MAINFRAME_CABLE_TRAY.interactionPosition);
    expect(zone?.size).toEqual(GUILD_MAINFRAME_CABLE_TRAY.interactionSize);

    const visualBottom =
      GUILD_MAINFRAME_CABLE_TRAY.visualPosition[1] - GUILD_MAINFRAME_CABLE_TRAY.visualSize[1] / 2;
    const interactionTop =
      GUILD_MAINFRAME_CABLE_TRAY.interactionPosition[1] + GUILD_MAINFRAME_CABLE_TRAY.interactionSize[1] / 2;
    expect(interactionTop).toBeGreaterThanOrEqual(visualBottom);

    expect(GUILD_MAINFRAME_CABLE_TRAY.interactionSize[0]).toBeGreaterThanOrEqual(
      GUILD_MAINFRAME_CABLE_TRAY.visualSize[0],
    );
    expect(GUILD_MAINFRAME_CABLE_TRAY.interactionSize[2]).toBeGreaterThanOrEqual(
      GUILD_MAINFRAME_CABLE_TRAY.visualSize[2],
    );
  });

  it('keeps the overhead interaction reachable from the floor', () => {
    const [x, y, z] = GUILD_MAINFRAME_CABLE_TRAY.interactionPosition;
    const [width, , depth] = GUILD_MAINFRAME_CABLE_TRAY.interactionSize;
    const standingPlayer = [x, 0, z] as const;
    const distance = Math.hypot(standingPlayer[0] - x, standingPlayer[1] - y, standingPlayer[2] - z);
    const proximityRange = Math.max(width, depth) / 2 + 1;

    expect(distance).toBeLessThan(proximityRange);
  });
});
