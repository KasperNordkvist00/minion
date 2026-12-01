// Minion on Cloudflare Workers: static game from /public, API routes reuse the original handlers.
import { DurableObject } from 'cloudflare:workers';
import { setEnv } from './blobs-shim.js';
import scores from '../netlify/functions/scores.mjs';
import duel from '../netlify/functions/duel.mjs';
import guesses from '../netlify/functions/guesses.mjs';
import skins from '../netlify/functions/skins.mjs';

export class Store extends DurableObject {
  async getValue(key) { return (await this.ctx.storage.get(key)) ?? null; }
  async putValue(key, value) { await this.ctx.storage.put(key, value); }
  async deleteValue(key) { await this.ctx.storage.delete(key); }
}

const ROUTES = { '/api/scores': scores, '/api/duel': duel, '/api/guesses': guesses, '/api/skins': skins };

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname.replace(/\/+$/, '');
    const handler = ROUTES[path];
    if (handler) {
      setEnv(env);
      try { return await handler(request); }
      catch (e) { return new Response(JSON.stringify({ error: 'server error' }), { status: 500, headers: { 'content-type': 'application/json' } }); }
    }
    if (path.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
