# Act I opening — coherence audit

Base: `6d00accffd37fd8c65df6043c435e01d7f34cc83`

Scope: the opening cinematic, the first room, the morning exploration, and the hand-off to the corridor/street. This is a source-level audit, not a claim that the sequence has been completed by a human playthrough.

## Confirmed structure

- `CinematicTimelineRunner.finishIntroWake` positions the player in `volodka_room`, sets `woke_up`, emits `scene:loaded`, and activates `first_reading` and `morning_sync`.
- After the wake staging delay, the runner opens story node `start`.
- `act1.structure.ts` routes `start` to `explore_mode` or `room_terminal_wake`; the normal exploration hub offers the desk, bookshelf, wardrobe, and corridor routes.
- `first_reading` expects `interacted_desk` and collection of `poem_2`.
- `morning_ritual` is a separate side quest whose objectives require terminal, wardrobe, bookshelf, intercom, tea, and kitchen-window flags.
- `morning_sync` is another side quest with a five-hour time limit.

## Confirmed inconsistencies / risks

1. **The desk flag is wired at the 3D trigger, not in the dialogue choice.** `room_desk` in `triggerZones.ts` sets `interacted_desk` as a zone effect; the dialogue node is not responsible for that flag. The bookshelf is gated by `interacted_desk`, and its zone effects collect `poem_2`. The center-monitor trigger also appears after desk examination and opens `terminal_boot_poem`, which can collect `poem_2`. The first-reading objective is therefore supported by physical interaction paths; the earlier dialogue-only inspection was incomplete.
2. **The desk's `poem_34` and the opening quest's `poem_2` are separate content beats.** The `room_table` story node collects `poem_34`; `room_bookshelf` and `terminal_boot_poem` provide `poem_2`. This is not by itself a defect. The remaining question is whether both physical paths are discoverable and whether quest guidance accurately explains the intended choice; preserve both poems until playtesting demonstrates otherwise.
3. **The opening has three overlapping quest tracks.** The cinematic activates `first_reading` and timed `morning_sync`; the first `start` choice triggers `morning_ritual`. The player can therefore receive a main reading objective plus two side-quest tracks immediately after the cinematic. This needs a deliberate priority/UX decision, not an arbitrary deletion.
4. **The scene hand-off depends on several asynchronous gates.** Wake staging, cinematic completion, a 9-second fallback, an 800ms re-assert, diegetic narrative opening, and `scene:loaded` all participate. Regression coverage must test both normal completion and skip/reduced-motion paths.

## Work sequence

1. Complete the trigger/flag inventory, including intercom, kitchen/tea, and corridor exit; verify every required flag has a reachable player-facing interaction.
2. Define one authoritative first-room progression contract: what is mandatory, what is optional, and what unlocks the corridor. Preserve optional exploration and all authored text.
3. Check whether quest hints, trigger visibility gates, and actual poem/interaction paths agree. Do not rewrite or replace protected poems.
4. Add regression tests for fresh game → wake → opening choice → desk/terminal/bookshelf/wardrobe → corridor, including skip/reduced-motion and save/reload.
5. Run the existing validation, unit, build, and Playwright vertical-slice checks. Human mobile playthrough remains a separate acceptance requirement.

## Guardrails

- No changes to protected-content snapshots or canonical poems.
- No forced teleport/debug progression in the player-facing path.
- No merge to `main` without explicit approval.
- A green automated run is not proof of a natural human playthrough.
