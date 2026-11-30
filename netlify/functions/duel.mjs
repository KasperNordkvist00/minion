// Minion Duel – lobbies where players take turns naming answers to the same prompt.
// GET  /api/minion/duel?code=ABCD            -> lobby state
// POST /api/minion/duel {action, code, id, ...} -> updated lobby state
// Actions: create, join, start, answer, timeout, giveup, leave, rematch
import { getStore } from '@netlify/blobs';

const store = () => getStore({ name: 'minion-duel', consistency: 'strong' });
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const BASE_MS = 15000, INTRO_MS = 3500, LIVES = 3, MAX_PLAYERS = 8;
const BONUS_S = [0, 1, 2, 3, 5, 7]; // extra seconds on your next turn by rarity tier
const cleanName = n => String(n || '').replace(/[^\p{L}\p{N} _.\-']/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const cleanId = i => String(i || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const alive = L => L.players.filter(p => p.hits < LIVES);
function nextAlive(L, fromIdx) {
  for (let k = 1; k <= L.players.length; k++) { const i = (fromIdx + k) % L.players.length; if (L.players[i].hits < LIVES) return i; }
  return fromIdx;
}
function pickPrompt(L) {
  const fresh = L.pool.filter(i => !L.seen.includes(i));
  const list = fresh.length ? fresh : L.pool;
  const p = list[Math.floor(Math.random() * list.length)];
  L.seen.push(p); if (L.seen.length > 60) L.seen.shift();
  return p;
}
function newRound(L, starter, now) {
  L.round += 1; L.prompt = pickPrompt(L); L.used = []; L.turn = starter; L.turnNo += 1;
  L.deadline = now + INTRO_MS + BASE_MS + 1000 * (L.players[starter].bonus || 0); L.players[starter].bonus = 0;
  L.roundStart = now;
}
function event(L, e) { L.events.push({ ...e, at: Date.now() }); if (L.events.length > 30) L.events.shift(); }
function applyMiss(L, reason, now) {
  const p = L.players[L.turn]; p.hits += 1;
  event(L, { type: 'hit', who: p.name, reason, hits: p.hits, out: p.hits >= LIVES });
  const left = alive(L);
  if (left.length <= 1) { L.phase = 'over'; L.winner = left[0] ? left[0].name : p.name; L.deadline = 0; event(L, { type: 'win', who: L.winner }); return; }
  const starter = p.hits < LIVES ? L.turn : nextAlive(L, L.turn);
  newRound(L, starter, now);
}

export default async (req) => {
  const s = store(), now = Date.now();
  if (req.method === 'GET') {
    const code = cleanCode(new URL(req.url).searchParams.get('code'));
    const L = code && await s.get('lobby-' + code, { type: 'json' });
    if (!L) return json({ error: 'Lobby not found' }, 404);
    return json({ ...L, now });
  }
  if (req.method !== 'POST') return json({ error: 'GET or POST only' }, 405);
  let b; try { b = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
  const id = cleanId(b.id), name = cleanName(b.name);
  if (!id) return json({ error: 'missing id' }, 400);

  if (b.action === 'create') {
    if (name.length < 2) return json({ error: 'Enter a name first' }, 400);
    const pool = (Array.isArray(b.pool) ? b.pool : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < 1000).slice(0, 400);
    if (pool.length < 5) return json({ error: 'bad prompt pool' }, 400);
    let code = '';
    for (let tries = 0; tries < 20; tries++) { code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join(''); if (!(await s.get('lobby-' + code))) break; }
    const L = { code, host: id, phase: 'lobby', players: [{ id, name, hits: 0, bonus: 0 }], pool, seen: [], round: 0, prompt: -1, used: [], turn: 0, turnNo: 0, deadline: 0, events: [], winner: '', created: now, v: 1 };
    await s.setJSON('lobby-' + code, L);
    return json({ ...L, now });
  }

  const code = cleanCode(b.code);
  const key = 'lobby-' + code;
  const L = await s.get(key, { type: 'json' });
  if (!L) return json({ error: 'Lobby not found' }, 404);
  const me = L.players.findIndex(p => p.id === id);

  switch (b.action) {
    case 'join': {
      if (me >= 0) { if (name.length >= 2) L.players[me].name = name; break; }
      if (L.phase !== 'lobby') return json({ error: 'That duel has already started' }, 409);
      if (L.players.length >= MAX_PLAYERS) return json({ error: 'Lobby is full' }, 409);
      if (name.length < 2) return json({ error: 'Enter a name first' }, 400);
      const taken = L.players.some(p => p.name.toLowerCase() === name.toLowerCase());
      L.players.push({ id, name: taken ? (name + ' 2').slice(0, 20) : name, hits: 0, bonus: 0 });
      event(L, { type: 'join', who: name });
      break;
    }
    case 'leave': {
      if (me < 0) break;
      if (L.phase === 'lobby') { L.players.splice(me, 1); if (L.host === id && L.players[0]) L.host = L.players[0].id; }
      else { L.players[me].hits = LIVES; event(L, { type: 'left', who: L.players[me].name }); if (L.phase === 'play') { if (alive(L).length <= 1) { L.phase = 'over'; L.winner = alive(L)[0]?.name || ''; } else if (L.turn === me) newRound(L, nextAlive(L, me), now); } }
      break;
    }
    case 'start': case 'rematch': {
      if (id !== L.host) return json({ error: 'Only the host can start' }, 403);
      if (L.players.length < 2) return json({ error: 'Need at least 2 players' }, 409);
      if (b.action === 'start' && L.phase !== 'lobby') break;
      L.players.forEach(p => { p.hits = 0; p.bonus = 0; });
      L.phase = 'play'; L.round = 0; L.winner = ''; L.events = [];
      newRound(L, Math.floor(Math.random() * L.players.length), now);
      event(L, { type: 'start' });
      break;
    }
    case 'answer': {
      if (L.phase !== 'play' || me !== L.turn || Number(b.turnNo) !== L.turnNo) return json({ error: 'Not your turn', ...L, now }, 409);
      if (now > L.deadline + 1500) return json({ error: 'Too late', ...L, now }, 409);
      const label = String(b.label || '').slice(0, 80), tier = Math.max(0, Math.min(5, Number(b.tier) | 0));
      if (!label) return json({ error: 'missing answer' }, 400);
      if (L.used.some(u => u.label.toLowerCase() === label.toLowerCase())) return json({ error: 'Already said', ...L, now }, 409);
      L.used.push({ label, tier, who: L.players[me].name });
      L.players[me].bonus = (L.players[me].bonus || 0) + BONUS_S[tier];
      event(L, { type: 'answer', who: L.players[me].name, label, tier, bonus: BONUS_S[tier] });
      const nx = nextAlive(L, me); L.turn = nx; L.turnNo += 1;
      L.deadline = now + BASE_MS + 1000 * (L.players[nx].bonus || 0); L.players[nx].bonus = 0;
      break;
    }
    case 'giveup': {
      if (L.phase !== 'play' || me !== L.turn) break;
      applyMiss(L, 'gave up', now);
      break;
    }
    case 'timeout': {
      if (L.phase !== 'play' || Number(b.turnNo) !== L.turnNo || now < L.deadline) break;
      applyMiss(L, 'ran out of time', now);
      break;
    }
    default: return json({ error: 'unknown action' }, 400);
  }
  L.v = (L.v || 0) + 1;
  await s.setJSON(key, L);
  return json({ ...L, now });
};

export const config = { path: '/api/duel' };
