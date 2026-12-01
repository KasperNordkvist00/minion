# Minion — project notes for Claude

Minion is Kasper's daily League of Legends rare-answer trivia game (inspired by "One in a Krillion" and Targon Climb). Seven questions a day; the rarer your answer, the bigger the minion wave that pushes down the lane toward the enemy Nexus. Played by Kasper and his friends.

Live: https://minion.nordkvist-kasper.workers.dev (Cloudflare Workers, auto-deploys from `main`).
The old Netlify site (minion-lol.netlify.app) is paused and retired — don't deploy there.

## Layout
- `public/index.html` — the whole client: SVG lane scene, tween engine, WebAudio SFX, answer matching, daily rotation, leaderboard UI, Duel UI.
- `public/data.js` — `window.KD = { champs, extra (aliases), prompts, ids (Data Dragon ids), ver, fam }`.
  Each prompt: `{ q, c: 'champ'|'kit'|'skin'|'lore'|'pro'|'game', a: [[label, score, owner?], ...], u?: 'fam'|'skins', h?: 1 (hidden), from?: dayNo }`.
- `netlify/functions/*.mjs` — API handlers (scores, duel, guesses, skins). Despite the folder name they run on Cloudflare: `worker/index.js` routes `/api/*` to them, and `@netlify/blobs` is aliased to `worker/blobs-shim.js` (Durable Object storage). See `wrangler.jsonc`.

## Rarity
- Tiers are percentiles within a prompt: Iron 10, Silver 25, Gold 40, Diamond 60, Master 85, One in a Minion 100 (thresholds .15/.35/.55/.75/.9, midpoint ties).
- Champion familiarity `fam` = 55% ranked pick/ban, 30% skin count, 15% wiki mentions.
- Skins: champion popularity^1.3 × skin tier weight, legacy ×0.75, newer skins slightly higher. "Name a skin" loads all skins from `/api/skins` (CommunityDragon, cached a week).
- Player guesses (`/api/guesses`) blend into the tiers once a prompt has 20+ answers.
- Meme and Summoner's Rift location prompts are hand-estimated.

## Rules of the road
- Daily questions are seeded by Stockholm date (`dayNo()`, launch 2026-11-25). Never change today's daily mid-day: new prompts get `from: <tomorrow's dayNo>`, and old days keep their rotation (`NEWROT`).
- Keep Riot's "Legal Jibber Jabber" notice in the footer.
- Test logic with node harnesses before pushing; pushing to `main` deploys.
