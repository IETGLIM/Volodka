import { describe, expect, it } from 'vitest';
import { DIALOGUE_NODES } from '@/data/dialogue';
import { INITIAL_LORE_ENTRIES } from '@/data/loreEntries';
import { LORE_SCENE_MAP } from '@/data/loreSceneMap';
import { NPC_DEFINITIONS } from '@/data/npcDefinitions';
import { NARRATIVE_EXPANSION_TRIGGER_ZONES } from '@/data/narrativeExpansionTriggerZones';
import { ACT4_STORY_EXPANDED_NODES } from '@/data/story/act4-story-expanded';
import { STORY_NODES_ACT1_OFFICE_AFTERMATH } from '@/data/story/act1ExtendedOfficeAftermath';
import { ACT34_CASE_EXPANSION_STORY_NODES } from '@/data/story/act34CaseExpansions';
import { EXPLORATION_DIALOGUE_NODES } from '@/data/explorationDialogueNodes';
import act1Texts from '@/data/story/texts/act1.json';
import act3Texts from '@/data/story/texts/act3.json';
import act4Texts from '@/data/story/texts/act4.json';
import act5Texts from '@/data/story/texts/act5.json';
import act7Texts from '@/data/story/texts/act7.json';
import { ACT5_STORY_EXPANDED_NODES } from '@/data/story/act5-story-expanded';

const loreById = new Map(INITIAL_LORE_ENTRIES.map((entry) => [entry.id, entry]));

function lore(id: string) {
  const entry = loreById.get(id);
  if (!entry) throw new Error(`Missing canonical lore entry: ${id}`);
  return entry;
}

describe('canonical narrative lore consistency', () => {
  it('keeps Volodka at 34 in the Act 1 start and persistent codex entries', () => {
    expect(act1Texts.start.text).toContain('тебе тридцать четыре');
    expect(act1Texts.skip_prologue_intro.text).toContain('тебе тридцать четыре');
    expect(lore('lore_vladimir').body).toContain('34 года');
    expect(lore('lore_volodka_thirty_three').title).toContain('Тридцать четвёртый год');
    expect(lore('lore_volodka_thirty_three').body).toContain('Мне тридцать четыре');
    expect(LORE_SCENE_MAP.volodka_room).toContain('lore_volodka_thirty_three');
  });

  it('keeps Volodka living with both parents and Zarema as a close neighbour', () => {
    expect(lore('lore_vladimir').body).toContain('с матерью и отцом');
    expect(lore('lore_zarema').body).toContain('с родителями');
    expect(lore('lore_zarema').body).toContain('соседней комнате');
    expect(lore('lore_home_evening_routine').body).toContain('его родители');
    expect(lore('lore_zarema_albert_backstory').body).toContain('с родителями');
  });

  it('keeps parents present in both base and exploration kitchen scenes', () => {
    const baseKitchen = act1Texts.kitchen_table.text;
    const explorationKitchen = EXPLORATION_DIALOGUE_NODES.explore_kitchen_table.text;

    for (const text of [baseKitchen, explorationKitchen]) {
      expect(text).toContain('мать');
      expect(text).toContain('отец');
      expect(text).not.toContain('единственный человек');
      expect(text).toContain('Зарема');
    }
  });

  it('places Zarema and Albert meeting after the 2029 Great Crash', () => {
    const backstory = lore('lore_zarema_albert_backstory').body;
    expect(backstory).toContain('в конце 2029 года');
    expect(backstory).toContain('после Великого Сбоя');
  });

  it('matches the 1986 Zarya-M build date to the 2034 present', () => {
    expect(lore('lore_quantum_computer').body).toContain('сорок восемь лет');
    expect(DIALOGUE_NODES.dmitry_about_factory.text).toContain('Сорок восемь лет');
    expect(DIALOGUE_NODES.dmitry_factory_impossible.text).toContain('Сорок восемь лет назад');
  });

  it('keeps the Act 1 Friday beat consistent in base and active story sources', () => {
    const firstFriday = 'Первая пятница после сегодняшнего разговора в гильдии';
    const baseText = act1Texts.friday_arrives.text;
    const activeText = STORY_NODES_ACT1_OFFICE_AFTERMATH.friday_arrives.text;
    const afterSpleenText = STORY_NODES_ACT1_OFFICE_AFTERMATH.friday_spleen_night.text;

    expect(baseText).toContain(firstFriday);
    expect(activeText).toContain(firstFriday);
    expect(baseText).not.toMatch(/147|сто сорок седьм/i);
    expect(activeText).not.toMatch(/147|сто сорок седьм/i);
    expect(afterSpleenText).not.toContain('147-я рекурсия');
  });

  it('keeps Maria’s 2022–2034 biography and identity split coherent', () => {
    const origin = lore('lore_maria_origin').body;
    const secret = lore('lore_maria_secret').body;
    const specialCircuit = lore('lore_victoria_special_circuit').body;

    expect(origin).toContain('В 2022 году');
    expect(origin).toContain('Марии было четырнадцать');
    expect(origin).toContain('к 2030 году');
    expect(origin).toContain('В 2031-м, в двадцать три года');
    expect(origin).toContain('К 2034 году Марии двадцать шесть');
    expect(origin).toContain('Отдельную работу над кодом «Ока» она ведёт с 2027 года');
    expect(secret).toContain('В 2030-м');
    expect(secret).toContain('В 2031-м');
    expect(specialCircuit).toContain('«Viktoriya M.» — имя, под которым там числилась Мария');
    expect(specialCircuit).toContain('12% повреждённой цифровой копии');
    expect(specialCircuit).toContain('одноимённому инциденту, обнаруженному за три недели');
    expect(act1Texts.maria_introduction.text).toContain('После Великого Сбоя');
    expect(act1Texts.maria_introduction.text).not.toContain('До Краха');
    expect(DIALOGUE_NODES.maria_dialogue_identity.text).toContain('В старом внешнем контуре меня знали как Викторию');
    expect(DIALOGUE_NODES.maria_revelation.text).toContain('Моё имя при рождении — Мария');
    expect(DIALOGUE_NODES.maria_revelation.text).not.toContain('Виктория Королёва');
  });

  it('keeps Maria human and her 12% recovered imprint distinct across Acts 3–7', () => {
    const revelation = act3Texts.act3_maria_revelation;
    const accepted = act3Texts.act3_maria_truth_accepted.text;
    const broadcast = act4Texts.act4_broadcast_prep.text;
    const sacrificeEpilogue = act5Texts.act5_epilogue.text;
    const reconciliation = act5Texts.ending_reconciliation.text;
    const machineEnding = act5Texts.ending_machine.text;
    const finalWalk = act7Texts.act7_final_walk.text;
    const future = act7Texts.act7_maria_future.text;

    expect(revelation.text).toContain('Моё имя — Мария');
    expect(revelation.text).toContain('двенадцать процентов');
    expect(revelation.text).toContain('цифровой отпечаток');
    expect(revelation.text).not.toMatch(/«Я — первый живой код/i);
    expect(revelation.text).not.toContain('я написала их все');
    expect(accepted).toContain('не половина тела и не вся я');
    expect(accepted).toContain('двенадцать процентов');
    expect(broadcast).toContain('Цифровой отпечаток памяти Марии');
    expect(broadcast).not.toContain('цифровая половина');
    expect(sacrificeEpilogue).toContain('двенадцать процентов восстановленной копии');
    expect(reconciliation).toContain('Сама Мария остаётся человеком');
    expect(reconciliation).not.toContain('обеими своими половинами');
    expect(machineEnding).not.toContain('как Виктория');
    expect(finalWalk).toContain('впервые встретил Марию');
    expect(future).toContain('двенадцать процентов восстановленной копии');
    expect(future).toContain('останусь человеком');
    expect(ACT5_STORY_EXPANDED_NODES.act5_exp_factory_zarya_hum.text)
      .toContain('Сорок восемь лет она жила с ровным гулом');
  });

  it('keeps Albert as a cafe guest and the barista as a separate NPC', () => {
    const albert = NPC_DEFINITIONS.find((npc) => npc.id === 'albert');
    const barista = NPC_DEFINITIONS.find((npc) => npc.id === 'cafe_barista');
    const message = act4Texts.act4_quiet_albert_message;

    expect(albert?.description).toContain('постоянный гость кафе');
    expect(albert?.description).not.toContain('Бариста');
    expect(barista?.description).toContain('Бариста кафе');
    expect(message.text).toContain('Я попросил бариста оставить одну');
    expect(message.text).not.toContain('Я сварил сегодня сто двадцать чашек');
    expect(message.contextNote).toContain('постоянного гостя');
    expect(message.contextNote).not.toContain('баристы Альберта');
  });

  it('calculates the bunker message wall span against the 2034 story present', () => {
    const wall = NARRATIVE_EXPANSION_TRIGGER_ZONES.find(
      (zone) => zone.id === 'aaa_underground_bunker_messages',
    );

    expect(JSON.stringify(wall)).toContain('Самая старая — 1989-й');
    expect(JSON.stringify(wall)).toContain('Самая свежая — вчера');
    expect(JSON.stringify(wall)).toContain('сорок пять лет тишины');
    expect(JSON.stringify(wall)).not.toContain('тридцать пять лет');
  });

  it('keeps factory history dates readable and separate from Zarya-M age', () => {
    expect(ACT4_STORY_EXPANDED_NODES.act4_exp_factory_glimpse.text)
      .toContain('резонансом пятидесяти герц, который не отключался с 1987 года');
    expect(ACT4_STORY_EXPANDED_NODES.act4_exp_factory_baba_zina_call.text)
      .toContain('Ламповый приёмник из 1973 года');
    expect(ACT5_STORY_EXPANDED_NODES.act5_exp_factory_baba_zina_tea.text)
      .toContain('«В 1987 году я паяла платы');
    expect(ACT5_STORY_EXPANDED_NODES.act5_exp_factory_welder_poem.text)
      .toContain('маской, которая помнит 1984 год');
  });

  it('separates the 2029 Great Crash date from the 2034 incident #4729', () => {
    const mirrorClue = act5Texts.ending_machine_mirror.choices[4];
    expect(mirrorClue).toContain('дата Великого Сбоя — 8 марта 2029 года');
    expect(mirrorClue).toContain('код #4729 из дела, открытого в 2034-м');
  });

  it('keeps Maria distinct from the separate cafe barista', () => {
    const maria = lore('lore_maria_secret').body;
    const origin = lore('lore_maria_origin').body;
    const cafe = lore('lore_cafe_blue_hole').body;

    expect(maria).toContain('в переулке возле «Синей ямы»');
    expect(maria).toContain('не бариста за стойкой');
    expect(maria).not.toContain('тихую баристу');
    expect(maria).toContain('узнаёт почерк Владимира в архивах');
    expect(maria).toContain('не знает всей глубины его роли');
    expect(maria).not.toContain('Мария не знает, что Владимир — поэт кода');
    expect(origin).toContain('не работает за стойкой');
    expect(cafe).toContain('отдельный мужчина-бариста');
    expect(cafe).toContain('Мария под именем Виктория — другая посетительница');
    expect(lore('lore_maria').title).toContain('Мария');
  });

  it('explains why Albert is both sheltered by the cafe and lives with Zarema', () => {
    const history = lore('lore_zarema_albert_backstory').body;
    const home = lore('lore_zarema_albert_home').body;

    expect(history).toContain('временный приют в «Синей яме»');
    expect(history).toContain('позднее');
    expect(history).toContain('комнату, которую они делят в коммуналке');
    expect(home).toContain('Комната Заремы и Альберта');
  });

  it('uses the canonical Great Crash timestamp and preserves the 4729 clue as a later echo', () => {
    const fedor = ACT34_CASE_EXPANSION_STORY_NODES.thread_fyodor_2029.text;
    const crossref = ACT34_CASE_EXPANSION_STORY_NODES.maria_records_crossref.text;

    expect(fedor).toContain('Восьмого марта 2029 года');
    expect(fedor).toContain('ноль три сорок семь');
    expect(fedor).not.toContain('октября');
    expect(crossref).toContain('нового инцидента, обнаруженного три недели назад, в 2034 году');
    expect(crossref).toContain('Сам инцидент не произошёл в 2029-м');
  });

  it('routes Maria’s archived voice separately from the physical Victoria keeper', () => {
    expect(DIALOGUE_NODES.victoria_vault_truth_revealed.speakerId).toBe('maria');
    expect(DIALOGUE_NODES.victoria_human_question.speakerId).toBe('maria');
    expect(DIALOGUE_NODES.victoria_sacrifice.speakerId).toBe('maria');
    expect(DIALOGUE_NODES.victoria_after_storm.speakerId).toBe('maria');
    expect(DIALOGUE_NODES.victoria_sacrifice_debate.speakerId).toBe('maria');
    expect(DIALOGUE_NODES.ws17b_victoria_memory_bridge.speakerId).toBe('maria');
    expect(DIALOGUE_NODES.victoria_greeting.speakerId).toBe('victoria');
    expect(DIALOGUE_NODES.ws23b_victoria_vault_key.speakerId).toBe('victoria');
    expect(DIALOGUE_NODES.victoria_vault_truth_revealed.text).toContain('цифровой отпечаток Марии');
    expect(DIALOGUE_NODES.victoria_sacrifice.text).toContain('Мария — физический человек — останется жить');
    expect(DIALOGUE_NODES.victoria_after_storm.text).toContain('она продолжает жить вне Сети');
  });

  it('keeps Maria and the guild vault keeper as two distinct people', () => {
    expect(DIALOGUE_NODES.maria_milestone_50_name.speakerId).toBe('maria');
    expect(DIALOGUE_NODES.maria_milestone_50_name.text).toContain('настоящее имя — Мария');
    expect(DIALOGUE_NODES.victoria_greeting.speakerId).toBe('victoria');
    expect(lore('lore_maria_secret').body).toContain('отдельной хранительницей');
  });
});
