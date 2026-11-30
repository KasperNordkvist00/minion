# Minion ⚔

Daily League of Legends quiz where rare answers win. Push your minion wave down the lane to the enemy Nexus, or duel your friends.

- `public/index.html` – the game, `public/data.js` – prompts and rarity data
- `netlify/functions/scores.mjs` – daily + all-time leaderboard (`/api/scores`)
- `netlify/functions/duel.mjs` – duel lobbies (`/api/duel`)
- Data stored in Netlify Blobs (stores `minion-scores`, `minion-duel`)

Rarity data: League of Legends Wiki, Leaguepedia, Riot Data Dragon and Lolalytics (pulled Nov 2026).

Minion isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
