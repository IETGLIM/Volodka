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

1. **The first-reading objective and desk interaction are not visibly joined in the inspected dialogue definition.** `explore_room_table` offers reading the poem or inspecting the guild message, but its choices do not set `interacted_desk`; they visit `room_table` instead. The quest objective explicitly waits for `interacted_desk`. We must trace the 3D interaction dispatcher before deciding whether another layer sets this flag.
2. **The desk story node grants a different poem ID from the first-reading quest target.** `room_table` in `act1.structure.ts` collects `poem_34`, while `first_reading` waits for `poem_2`. The bookshelf dialogue can collect `poem_2`. This may be intentional content placement, but quest wording and hint currently point the player toward the desk/monitor, so the player-facing guidance is inconsistent.
3. **The opening has three overlapping quest tracks.** The cinematic activates `first_reading` and timed `morning_sync`; the first `start` choice triggers `morning_ritual`. The player can therefore receive a main reading objective plus two side-quest tracks immediately after the cinematic. This needs a deliberate priority/UX decision, not an arbitrary deletion.
4. **The scene hand-off depends on several asynchronous gates.** Wake staging, cinematic completion, a 9-second fallback, an 800ms re-assert, diegetic narrative opening, and `scene:loaded` all participate. Regression coverage must test both normal completion and skip/reduced-motion paths.

## Work sequence

1. Trace the actual desk/terminal/wardrobe/bookshelf trigger dispatch and all writers of `interacted_desk`, `morning_ritual_terminal`, and `poem_2`.
2. Define one authoritative first-room progression contract: what is mandatory, what is optional, and what unlocks the corridor. Preserve optional exploration and all authored text.
3. Align quest descriptions/hints with the actual physical interactions and poem IDs. Do not rewrite or replace protected poems.
4. Add regression tests for fresh game → wake → opening choice → desk/terminal/bookshelf/wardrobe → corridor, including skip/reduced-motion and save/reload.
5. Run the existing validation, unit, build, and Playwright vertical-slice checks. Human mobile playthrough remains a separate acceptance requirement.

## Guardrails

- No changes to protected-content snapshots or canonical poems.
- No forced teleport/debug progression in the player-facing path.
- No merge to `main` without explicit approval.
- A green automated run is not proof of a natural human playthrough.
