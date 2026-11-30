# World UI v1 — integration preview
This branch is based on the actual Kotsunz main at 8f1378822a22eb1d890c240d5af20f3d68516af5. It is not a separate game. Title/account markup, network, host adjudication, storage, character master, existing assets, rewards, and quiz data are preserved. The only edits to index.html are a stylesheet link, home facility/nav controls that delegate to existing controls, and visual position variables in renderRoster. Existing IDs are unchanged.
- Home: clickable academy map, all existing battle modes, collection, dex, gacha, selfie, title/profile and account.
- Battle: 2–10 players on an elliptical ring with local player at the front; real drawCreature, HP, status, skill effects, timer, question and existing answers retained. No artificial ranking.
- Results: original winner, ranking, rewards, rematch and leaving.
- Dex/collection/gacha/profile/lobby: cohesive navy, parchment and bronze visual skin.
- Ranking: existing device-local rank and titles, not a global leaderboard.
Art is custom scalable SVG concept artwork, not the approved painted mockup. Replace assets/world/town.svg and arena.svg with independently rendered, UI-free WebP artwork in a later verified asset pass. No imported third-party game art.
Not runtime tested: check title/account unchanged, restore, friend/CPU/online matches, 2–10 players, timers, image/audio quiz, skill selection, KO/ghost, results, gacha, dex filters, profile and 320–480px layouts before merging. Keep branch separate until visual approval and actual multi-device QA.
