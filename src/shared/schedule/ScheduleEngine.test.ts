import { describe, expect, it, beforeEach } from 'vitest';
import { sceneMatchesScheduleEntry } from '@/config/sceneInheritance';
import { getNPCsInScene, resetScheduleEngineCache } from '@/shared/schedule/ScheduleEngine';
import { hashScheduleContext, type ScheduleContext } from '@/shared/scheduleContext';

const BASE_CTX: ScheduleContext = {
  currentAct: 2,
  completedQuestIds: new Set(),
  activeFlagKeys: new Set(),
  playerFlags: {},
};

describe('ScheduleEngine scene variant integration', () => {
  beforeEach(() => {
    resetScheduleEngineCache();
  });

  it('matches parent schedule entries when player is in a variant scene', () => {
    expect(sceneMatchesScheduleEntry('pier_evening', 'river_pier')).toBe(true);
    expect(sceneMatchesScheduleEntry('river_pier', 'pier_evening')).toBe(false);
    expect(sceneMatchesScheduleEntry('city_square', 'street_night')).toBe(true);
  });

  it('spawns Trofim on pier_evening via river_pier schedule', () => {
    const ctxHash = hashScheduleContext(BASE_CTX);
    expect(ctxHash).toBeTruthy();

    const eveningNpcIds = getNPCsInScene('pier_evening', 20, BASE_CTX);
    expect(eveningNpcIds).toContain('fisherman_trofim');

    const dayNpcIds = getNPCsInScene('pier_evening', 10, BASE_CTX);
    expect(dayNpcIds).toContain('fisherman_trofim');
  });

  it('spawns story NPCs registered for extension scenes', () => {
    expect(getNPCsInScene('city_square', 12, BASE_CTX)).toContain('street_poet');
    expect(getNPCsInScene('abandoned_factory', 12, { ...BASE_CTX, currentAct: 5 })).toContain(
      'baba_zina',
    );
    expect(
      getNPCsInScene('underground_bunker', 12, { ...BASE_CTX, currentAct: 6 }),
    ).toContain('guild_defector');
  });

  it('keeps the Act 1 colleague at the guild lobby after the summons without leaking into Act 2', () => {
    const act1Base: ScheduleContext = {
      ...BASE_CTX,
      currentAct: 1,
    };
    const summonedAct1: ScheduleContext = {
      ...act1Base,
      playerFlags: { guild_summons_received: true },
    };

    expect(getNPCsInScene('volodka_corridor', 21, act1Base)).toContain('office_colleague');
    expect(getNPCsInScene('office_day', 21, summonedAct1)).toContain('office_colleague');
    expect(getNPCsInScene('volodka_corridor', 21, summonedAct1)).not.toContain('office_colleague');

    const act2Relay: ScheduleContext = {
      ...summonedAct1,
      currentAct: 2,
      playerFlags: {
        guild_summons_received: true,
        cafe_relay_envelope_taken: true,
      },
    };
    expect(getNPCsInScene('cafe_evening', 21, act2Relay)).toContain('office_colleague');
  });

  it('keeps Act 1 story NPCs available across midnight while their story flags are active', () => {
    const act1Base: ScheduleContext = {
      ...BASE_CTX,
      currentAct: 1,
    };
    const chipAccepted: ScheduleContext = {
      ...act1Base,
      playerFlags: { accepted_maria_chip: true },
    };
    const guildSummoned: ScheduleContext = {
      ...act1Base,
      playerFlags: { guild_summons_received: true },
    };

    expect(getNPCsInScene('cafe_evening', 2, act1Base)).not.toContain('cafe_barista');
    expect(getNPCsInScene('cafe_evening', 2, chipAccepted)).toContain('cafe_barista');
    expect(getNPCsInScene('office_day', 2, act1Base)).not.toContain('office_alexander');
    expect(getNPCsInScene('office_day', 2, guildSummoned)).toContain('office_alexander');
    expect(getNPCsInScene('office_day', 2, guildSummoned)).toContain('office_colleague');
  });

  it('keeps Albert at the cafe until the Friday bridge is actually heard', () => {
    const act1Base: ScheduleContext = {
      ...BASE_CTX,
      currentAct: 1,
    };
    const bridgePending: ScheduleContext = {
      ...act1Base,
      playerFlags: { friday_spleen_written: true },
    };
    const bridgeHeard: ScheduleContext = {
      ...act1Base,
      playerFlags: {
        friday_spleen_written: true,
        friday_albert_bridge_heard: true,
      },
    };

    expect(getNPCsInScene('cafe_evening', 23, act1Base)).not.toContain('albert');
    expect(getNPCsInScene('cafe_evening', 23, bridgePending)).toContain('albert');
    expect(getNPCsInScene('cafe_evening', 2, bridgePending)).toContain('albert');
    expect(getNPCsInScene('cafe_evening', 23, bridgeHeard)).not.toContain('albert');
  });

  it('keeps Maria on the night street until the chip conversation is complete', () => {
    const act1Base: ScheduleContext = {
      ...BASE_CTX,
      currentAct: 1,
    };
    const nightCityActive: ScheduleContext = {
      ...act1Base,
      playerFlags: { night_city_call_started: true },
    };
    const connectionComplete: ScheduleContext = {
      ...act1Base,
      playerFlags: {
        night_city_call_started: true,
        maria_connection_done: true,
      },
    };

    expect(getNPCsInScene('street_night', 2, act1Base)).not.toContain('maria');
    expect(getNPCsInScene('street_night', 2, nightCityActive)).toContain('maria');
    expect(getNPCsInScene('street_night', 23, nightCityActive)).toContain('maria');
    expect(getNPCsInScene('street_night', 2, connectionComplete)).not.toContain('maria');
  });

  it('keeps Albert and Maria present for the Act 2 opening beats, including after midnight', () => {
    const act2Opening: ScheduleContext = {
      ...BASE_CTX,
      currentAct: 2,
      playerFlags: { act2_started: true },
    };
    expect(getNPCsInScene('cafe_evening', 2, act2Opening)).toContain('albert');
    expect(getNPCsInScene('street_night', 2, act2Opening)).toContain('maria');

    const mariaSearchActive: ScheduleContext = {
      ...act2Opening,
      playerFlags: { act2_started: true, act2_maria_search_active: true },
    };
    expect(getNPCsInScene('cafe_evening', 2, mariaSearchActive)).not.toContain('albert');
    expect(getNPCsInScene('street_night', 2, mariaSearchActive)).toContain('maria');

    const networkInitiated: ScheduleContext = {
      ...act2Opening,
      playerFlags: { act2_started: true, network_member: true },
    };
    expect(getNPCsInScene('street_night', 2, networkInitiated)).not.toContain('maria');
  });

  it('places Zeka on factory_roof during act 6 lookout', () => {
    const act6Ctx: ScheduleContext = {
      ...BASE_CTX,
      currentAct: 6,
      playerFlags: { zeka_trusted: true },
      activeFlagKeys: new Set(['zeka_trusted']),
    };
    const npcIds = getNPCsInScene('factory_roof', 14, act6Ctx);
    expect(npcIds).toContain('zeka');
  });
});
