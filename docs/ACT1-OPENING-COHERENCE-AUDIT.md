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


## Additional player-reported defects (first-room acceptance)

The player reports that a fresh opening presents several quests without enough narrative context, camera and controls feel incorrect, consumed object labels remain visible, and interactions feel like a button press followed by a large text panel rather than a staged physical action.

### Newly confirmed source findings

1. **Quest burst is authored into the wake hand-off.** `CinematicTimelineRunner.finishIntroWake` dispatches activation of both `first_reading` and `morning_sync` immediately after the wake cinematic. The opening story route can then activate `morning_ritual` as a further track. This matches the reported quest overload. Do not delete quest content: stage activation so the player receives context and one understandable immediate objective at a time. Verify all activation sites and timer semantics before changing this.
2. **Consumed one-time object prompts can remain in the world.** `InteractionController` persists use in `interactiveObjectStates` and rejects a repeated interaction, but `InteractiveTriggers` originally filtered visible zones only by scene and `isTriggerZoneAvailable`; it did not pass the persisted interaction states. PR #71 proposes the narrow fix and regression tests.
3. **There is already a staged FSM for NPC interaction** (`Idle → Approach → Cutscene → Align → Lock → Dialogue → Exit`) and a procedural player animation layer with states such as sitting, sleeping, talking and working. The object-interaction route must be inspected separately; do not assume these NPC stages currently animate desk, wardrobe, window, bookshelf or terminal interactions.
4. **Camera input is split between FollowCamera, camera strategies, ownership state and orbit input.** `useCameraOrbitInput` supports mouse drag and touch/pinch, but this alone does not establish that the full player-facing camera feel is correct on mobile. Reproduce the actual touch controls and camera ownership hand-off through the wake-to-exploration transition before tuning sensitivity or camera distance.

### Revised acceptance criteria for the opening

- The wake scene communicates who the protagonist is, what just happened, and why the first action matters before adding a quest to the journal.
- Only one primary objective is foregrounded at a time; secondary tracks remain dormant until the story introduces them. No timed objective starts before the player understands it.
- Camera and movement are usable immediately after the cinematic hand-off on both desktop and touch devices; no invisible camera ownership or stuck input state.
- A completed one-time interaction removes its marker and prompt, with the used state surviving save/load.
- Object interactions are staged actions: the protagonist approaches or turns toward the object, changes pose, performs an appropriate action animation, and only then presents concise diegetic feedback/story. Reusable objects can have repeat behavior; one-time story beats do not leave stale markers.
- The opening can be played from a fresh save without debug teleports or forced trigger activation.

### Implementation order

1. Land and validate the one-time prompt visibility fix (PR #71).
2. Map all quest activation call sites and introduce a narrative quest-delivery sequence with no premature timers.
3. Audit camera ownership and touch/movement input at the cinematic hand-off; add tests for the transition and mobile input path.
4. Build a reusable staged object-interaction controller using existing player animation capabilities, then author first-room interactions (desk, terminal, bookshelf, wardrobe, window, door) as short physical beats rather than generic text dumps.
5. Add end-to-end coverage for a fresh-save playthrough through the first room and corridor.

No protected authored text or snapshots are to be changed as part of these technical fixes.
