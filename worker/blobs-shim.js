// Stand-in for @netlify/blobs on Cloudflare: each named store is one Durable Object (strongly consistent).
let ENV;
export const setEnv = (env) => { ENV = env; };
export function getStore({ name }) {
  const stub = () => ENV.STORE.get(ENV.STORE.idFromName(String(name)));
  return {
    async get(key) { return (await stub().getValue(String(key))) ?? null; },
    async setJSON(key, value) { await stub().putValue(String(key), value); },
    async delete(key) { await stub().deleteValue(String(key)); },
  };
}
