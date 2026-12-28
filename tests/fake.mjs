// Cloudflare의 저장 공간과 번호표를 흉내 낸다. 시험과 개발용 서버가 함께 쓴다.
export class Store { constructor() { this.m = new Map(); } async get(k) { return structuredClone(this.m.get(k)); } async put(k, v) { if (typeof k === 'object') for (const q in k) this.m.set(q, structuredClone(k[q])); else this.m.set(k, structuredClone(v)); } async delete(k) { return this.m.delete(k); } async deleteAll() { this.m.clear(); } async setAlarm() { } }
export function makeEnv(Room, User) {
  const env = {}, space = (C, map) => ({ map, idFromName: n => n, get(n) { if (!map.has(n)) { const o = new C({ storage: new Store() }, env); map.set(n, o); } const o = map.get(n); return { fetch: async q => { if (o.down) throw new Error('down'); return o.fetch(typeof q === 'string' ? new Request(q) : q); } }; } });
  env.ROOMS = space(Room, new Map()); env.USERS = space(User, new Map()); return env;
}
