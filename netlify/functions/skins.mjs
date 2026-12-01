// Minion – every League skin, pulled from CommunityDragon and cached for a week.
// GET /api/skins -> { v, skins: [[name, champion, tier 0-5, legacy 0/1, skinNumber], ...] }
import { getStore } from '@netlify/blobs';

const B = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/';
const TIER = { kNoRarity: 0, kRare: 1, kEpic: 2, kLegendary: 3, kMythic: 4, kExalted: 4, kUltimate: 5, kTranscendent: 5 };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } });

async function build() {
  const [sk, cs] = await Promise.all(['skins.json', 'champion-summary.json'].map(f => fetch(B + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); })));
  const champ = Object.fromEntries(cs.map(c => [c.id, c.name]));
  const skins = [];
  for (const s of Object.values(sk)) {
    if (s.isBase) continue;
    const c = champ[Math.floor(s.id / 1000)];
    if (!c || !s.name) continue;
    skins.push([s.name.trim(), c, TIER[s.rarity] ?? 0, s.isLegacy ? 1 : 0, s.id % 1000]);
  }
  return { at: Date.now(), skins };
}

export default async () => {
  const store = getStore({ name: 'minion-skins', consistency: 'strong' });
  let cached = await store.get('all', { type: 'json' });
  if (!cached || Date.now() - cached.at > 7 * 864e5) {
    try { cached = await build(); await store.setJSON('all', cached); }
    catch (e) { if (!cached) return json({ error: 'skins unavailable' }, 502); }
  }
  return json({ v: cached.at, skins: cached.skins });
};

export const config = { path: '/api/skins' };
