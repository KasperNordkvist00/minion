// League Krillion – topplista. Sparar dagens resultat per spelare i Netlify Blobs.
// GET  /api/krillion/scores?day=YYYYMMDD  -> { day: [...], all: [...] }
// POST /api/krillion/scores  { name, day, score, grid, picks } -> första försöket per dag räknas
import { getStore } from '@netlify/blobs';

const store = () => getStore({ name: 'minion-scores', consistency: 'strong' });
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const cleanName = n => String(n || '').replace(/[^\p{L}\p{N} _.\-']/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
const cleanDay = d => (/^\d{8}$/.test(String(d)) ? String(d) : '');
const stockholmDay = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 864e5);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).replace(/-/g, '');
};

async function board(s, day) {
  const list = (await s.get('day-' + day, { type: 'json' })) || [];
  const all = (await s.get('alltime', { type: 'json' })) || {};
  const allList = Object.entries(all).map(([name, v]) => ({ name, games: v.games, total: v.total, best: v.best, bestDay: v.bestDay || '', bestGrid: v.bestGrid || '', avg: Math.round(v.total / v.games) }))
    .sort((a, b) => b.best - a.best || b.avg - a.avg);
  return { day: list.sort((a, b) => b.score - a.score || a.at - b.at), all: allList };
}

export default async (req) => {
  const s = store();
  if (req.method === 'GET') {
    const day = cleanDay(new URL(req.url).searchParams.get('day')) || stockholmDay();
    return json(await board(s, day));
  }
  if (req.method !== 'POST') return json({ error: 'GET or POST only' }, 405);
  let body; try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
  const name = cleanName(body.name), day = cleanDay(body.day), score = Number(body.score);
  if (name.length < 2) return json({ error: 'Namnet måste ha minst 2 tecken' }, 400);
  if (![stockholmDay(-1), stockholmDay(), stockholmDay(1)].includes(day)) return json({ error: 'fel dag' }, 400);
  if (!Number.isInteger(score) || score < 0 || score > 700 || score % 5) return json({ error: 'ogiltig poäng' }, 400);
  const grid = String(body.grid || '').slice(0, 64);
  const picks = (Array.isArray(body.picks) ? body.picks : []).slice(0, 7).map(p => ({
    q: String(p.q || '').slice(0, 90), a: String(p.a || '').slice(0, 60), p: Number(p.p) || 0, t: Number.isInteger(p.t) ? p.t : -1,
  }));

  const key = 'day-' + day;
  const list = (await s.get(key, { type: 'json' })) || [];
  const existing = list.find(e => e.name.toLowerCase() === name.toLowerCase());
  if (existing) return json({ ok: false, already: true, ...(await board(s, day)) });
  list.push({ name, score, grid, picks, at: Date.now() });
  await s.setJSON(key, list);

  const all = (await s.get('alltime', { type: 'json' })) || {};
  const k = Object.keys(all).find(n => n.toLowerCase() === name.toLowerCase()) || name;
  const cur = all[k] || { games: 0, total: 0, best: 0 };
  const better = score > (cur.best || 0) || !cur.bestDay;
  all[k] = { games: cur.games + 1, total: cur.total + score, best: Math.max(cur.best, score), bestDay: better ? day : cur.bestDay, bestGrid: better ? grid : cur.bestGrid };
  await s.setJSON('alltime', all);
  return json({ ok: true, ...(await board(s, day)) });
};

export const config = { path: '/api/scores' };
