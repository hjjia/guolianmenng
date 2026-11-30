# Infinite garden generators

Current implementation: 2026-11-22. Each world has one continuing `intro` route. Retired `advanced` and `master` factories remain historical fixtures and do not contribute to current progression. See [the companion campaign delivery record](133-森林海洋普通起步与无限关卡重排.md).

## Ownership

- `WorldRoutes.ts` owns the current world route and counts distinct clears from its original first garden.
- `CampaignRhythm.ts` owns the common normal/hard/trial rhythm.
- `fruit/FruitCampaign.ts` owns orchard prerequisites and the V12 irrigation course; fruit candidate factories remain separate.
- `CompanionCampaign.ts` owns new forest V11 / ocean V10 curriculum, knowledge, candidate selection, palettes and validation. `OtherGardenCampaign.ts` persists references and dispatches historical recipes.
- `CompanionCandidates.ts` reconstructs immutable boards from fixed companion candidate data. Old forest V10 / ocean V9 factories supply canonical geometry; their old step formulas do not set new budgets.
- `AppearanceVariety.ts` owns discovery and rotation cadence through each theme's variety adapter. Theme catalogs own artwork IDs.

## Current companion contract

Forest introduces bridge, mushroom, twin gates, rolling log and optional treasure at sequential clears 9/21/41/71/111. Ocean introduces reef, tide, shell, bubble and living coral at the same milestones. Each lesson has two focused ordinary practice levels. Returning players retain known rules and receive missing lessons in order, at least four distinct clears apart.

New forest and ocean levels have normal, hard or trial difficulty. There is no relaxed or teaching difficulty. The first eight levels, new mechanics and focused practice use five matching categories. Ordinary mature levels use six; eligible mature hard/trial levels use six or seven. Appearance discoveries remain ordinary and introduce no unfamiliar mechanic.

Normal combinations target two learned mechanics. Hard/trial combinations target three after clear 60, subject to available qualified candidates. Pressure caps at two. No candidate may contain an unfamiliar rule except the single feature introduced by the current lesson. Ocean bubble/coral combinations are excluded from this pool.

## Qualification and infinite selection

`npm run gameplay:companion:qualify` evaluates two visible-state policies, replays the best successful route with its final budget and records a canonical definition hash. It does not use hints, boosters or the real future refill sequence. Normal leaves two moves beyond the observed reference; hard and trial leave one. New companion budgets never exceed 24 moves. These are existence checks, not shortest-path proofs or human win-rate measurements.

The runtime filters the fixed pool by world, difficulty, matching-category count, learned rules and pressure. It prefers a suitable mechanic count and avoids the most recent eight completed candidates when alternatives exist. Selection and color renaming use a stable level seed; retries do not perform new searches or roll new boards. Infinite progression reuses qualified geometry with legal combinations, appearance rotation and frozen color mappings.

New content needs new candidate IDs and a newly qualified definition. The generator rejects changes to committed IDs or definition hashes and fingerprints rules to isolate cached evaluations. Do not edit canonical factories after publication to rebalance existing saves.

## Compatibility and presentation

Saved published candidates, current new candidates and completed recipes remain pinned. Very early historical engines retain their existing explicit-restart migration boundary; loading or resuming does not opt into new rules. Reward receipts, existing appearance IDs, earned XP and materials remain intact.

Only Cocos scenes, Prefabs and materials own visuals. Rules do not import `cc`. Views bind difficulty and current lesson text without overriding editor-authored fonts or layout. The all-stage browser preview projects the selected stage's prerequisite knowledge in its isolated archive; it grants no real clears, XP or production knowledge.

`npm run gameplay:audit:routes` samples 500 assumed first clears per world without reading player saves. The full gameplay suite also checks reference wins, canonical hashes, palette bijections, curriculum prerequisites, fixed retry boards and transactional completion.
