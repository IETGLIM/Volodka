# Scene Production Readiness

This audit covers every entry in `SCENE_IDS`. It is a diagnostic tool, not a release certificate.

## Run

```bash
npm run audit:scenes
npm run audit:scenes -- --json
npm run build
npx playwright install chromium
npm run test:e2e:all-scenes
```

The Playwright smoke command starts the built game and requests every registered scene in one browser session. It verifies the exact active scene ID after each transition, preserves the gameplay canvas and a finite player position, inspects runtime GLB/texture/audio load failures from the shared Three.js loading diagnostics, and fails on uncaught browser errors or failed Rapier initialization. It is a mount and resource-load smoke only; it does not replace physical door traversal, visual inspection, audio listening, or device performance measurements.

The command checks scene definitions, collider values, doorway/exit links, visual-root mapping, static placements, prop and manifest registries, directly mounted authored room/procedural-AAA URLs, the canonical quality-aware street/plaza GLB collections, and local GLB files and scheduled NPC model availability. It also incorporates the full content-pipeline cross-reference validator for story nodes, dialogue, quests, NPCs, trigger zones, scenes, rewards, items, cutscenes and ambience, so unresolved interaction links become global blockers instead of living only in a separate validation command.

Local GLB validation checks the binary glTF 2.0 header, exact container length, ordered and bounded chunks, JSON metadata, embedded BIN-buffer size and `bufferViews` bounds. It reads the JSON chunk and chunk headers while skipping large BIN payloads by file offset, avoiding whole-model reads during the audit. This proves container consistency, not successful decompression, texture decoding, GPU upload or visual quality; those remain runtime checks. A placed manifest asset that is not shipped is a blocker because the current `GltfAsset` renderer returns `null`. An unknown prop model id is a blocker because the current prop renderer skips unresolved models.

## Continuous integration gate

`npm run audit:scenes` runs in CI for every push and pull request. Any code-verifiable blocker in any registered scene fails the workflow before the production build. After the build, `npm run test:e2e:all-scenes` mounts every registered scene in Chromium and fails on uncaught runtime errors, Rapier initialization failures or GLB/texture/audio load failures. This is a mount/resource smoke, not a physical traversal or visual/audio/performance certification. Findings marked `review` or `unverified` remain visible in the static report; a successful CI run is still not a production-readiness certificate.

## Status semantics

- `fail`: a static, code-verifiable contract is broken (for example a missing GLB, unknown prop id, invalid collider, or broken exit-to-doorway reference).
- `review`: the data is incomplete or declared policy lacks a verified runtime counterpart (for example an NPC uses a procedural fallback, or a legacy exit has no explicit connection type). A declared `portal` is a valid scripted transition; a declared physical `doorway` without a matching link is a blocker.
- `unverified`: the behavior requires a game run, rendered frame, device measurement or audio listening.
- `pass`: the checks that can be evaluated statically passed. It does not mean the scene is production-ready.

The report intentionally always returns `productionReady: false`. Runtime evidence is never inferred from code existence, a clean static report or a successful build.

## Runtime acceptance still required

For each location, record entry from connected scenes, spawn and return routes; walkable paths and Rapier collisions; door and interactable behavior; NPC presence and animation; camera and controls on desktop and touch (plus gamepad where supported); visual review on Low/Medium/High/Ultra/Auto; asset decoding and scene revisits; memory and frame-time on representative desktop/mobile GPUs; and music, ambience, SFX, transitions and volume balance.

The runtime record should identify the build/commit, device/GPU, browser, quality preset, route, defects and retest result. The repository does not yet contain that evidence registry, so runtime domains remain unverified.

## Quality ownership note

`assetOwnership.quality` is now resolved through `getSceneAssetQualityAvailability`. Scene prop dressing, manifest assets, interior assets, backdrop shells, authored shell preloads and GPU cache retention use the effective tier (`visualLite` → `lite`; otherwise `highUltra`). A `blocked` slot is omitted; a `deferred` backdrop waits for the scene-loaded gate. The audit still marks actual device behaviour unverified until rendered tests are recorded.

The existing geometric checker in `src/engine/scene/placementAudit.ts` is reused. Its static approximation does not replace a real physics and traversal test.


## Recorded runtime evidence

The per-scene registry is `src/config/sceneRuntimeAcceptance.ts`. It is intentionally empty at introduction: a missing record stays `unverified`, not green.

Each record binds a result to a commit SHA, device, GPU, browser, tested route and timestamp. Graphics checks additionally require the exact preset. Desktop/mobile performance checks require the preset and measured average FPS, p95 frame time and peak memory. A failed run becomes a blocker; a blocked run remains a review item. Incomplete evidence cannot count as a pass.

The required checks are desktop controls, touch controls, gamepad, scene transitions, traversal/collisions, NPC animation, asset streaming/re-entry, audio mix/transitions, all five graphics modes (Low/Medium/High/Ultra/Auto), and desktop/mobile performance.
