# Current project

This is the current Cocos Creator 3.8.0 game.

- Start in `assets/scenes/Launch.scene`. The five production scenes are configured in `tools/config/gameplay-build.json`.
- Rules, economy and deterministic local saves live in `assets/scripts/gameplay/`; Cocos views and controllers live in `assets/scripts/ui/gameplay/`.
- The three theme bundles and nine garden IDs are stable save identities. Preserve resource UUIDs and existing authored layouts.
- Garden maps use the nine seamless A textures and recycled LoopA prefabs. Do not restore old Start/B/C backgrounds or old map scenes.
- `npm run gameplay:typecheck`, `npm run test:gameplay`, and `npm run gameplay:build` are the main validation commands.
- Run `npm run gameplay:preview` for port 8767. Build the map preview separately to use `/maps/`.
- Historical source art, scenes, scripts and design workflows are archived under ignored `art-handoff/`. Do not add that directory or `backup/` to Git.
- Read the current [README](README.md) and [cleanup record](docs/game-renewal/66-项目清理结果与验证.md) before changing workflows.
