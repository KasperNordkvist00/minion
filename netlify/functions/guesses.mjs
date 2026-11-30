// Minion – what players actually answer. Used to blend real guess rates into rarity.
// GET  /api/guesses           -> { prompts: { [question]: { n, c: { [answer]: count } } } }
// POST /api/guesses { q, a } -> counts one answer ('' = miss / time out)
import { getStore } from '@netlify/blobs';

const store = () => getStore({ name: 'minion-guesses', consistency: 'strong' });
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

export default async (req) => {
  const s = store();
  if (req.method === 'GET') return json({ prompts: (await s.get('all', { type: 'json' })) || {} });
  if (req.method !== 'POST') return json({ error: 'GET or POST only' }, 405);
  let b; try { b = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
  const q = clean(b.q, 160), a = clean(b.a, 80);
  if (!q) return json({ error: 'missing question' }, 400);
  const all = (await s.get('all', { type: 'json' })) || {};
  if (!all[q] && Object.keys(all).length >= 400) return json({ ok: false });
  const g = all[q] || (all[q] = { n: 0, c: {} });
  g.n++;
  if (a) { if (g.c[a] == null && Object.keys(g.c).length >= 400) return json({ ok: false }); g.c[a] = (g.c[a] || 0) + 1; }
  await s.setJSON('all', all);
  return json({ ok: true });
};

export const config = { path: '/api/guesses' };
