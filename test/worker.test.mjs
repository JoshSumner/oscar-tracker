import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';

function setup(NOW) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  const prepare = (sql, args = []) => ({
    bind: (...a) => prepare(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => db.prepare(sql).run(...args),
    all: async () => ({ results: db.prepare(sql).all(...args) })
  });
  const env = { NOW, DB: { prepare, batch: l => Promise.all(l.map(s => s.all())) } };
  const call = async (path, body, device = 'phone') => {
    const res = await worker.fetch(new Request(`https://x/api/${path}`, { headers: { 'X-Device': device }, ...(body && { method: 'POST', body: JSON.stringify(body) }) }), env);
    return { status: res.status, ...await res.json() };
  };
  return { env, call };
}
const film = 'sinners', season = 2026;

test('ratings stay hidden until the ceremony, then open', async () => {
  const { env, call } = setup('2026-03-15T22:59:59Z');
  await call('join', { name: 'Ann' }); await call('join', { name: 'Bo' });
  assert.equal((await call('rate', { season, user: 'ann', film, rating: 9 }, 'anns-phone')).status, 200);
  assert.deepEqual((await call('state?season=2026&user=bo', null, 'bos-phone')).ratings, []);
  assert.equal((await call('state?season=2026&user=ann', null, 'anns-phone')).ratings[0].rating, 9);
  // Picking Ann's name on another device, or sending none, does not show the number.
  assert.equal((await call('state?season=2026&user=ann', null, 'bos-phone')).ratings[0].rating, null);
  assert.equal((await call('state?season=2026&user=ann', null, '')).ratings[0].rating, null);
  env.NOW = '2026-03-15T23:00:00Z';
  assert.equal((await call('state?season=2026&user=bo', null, 'bos-phone')).ratings[0].rating, 9);
});
test('watching toggles, and names match in any case', async () => {
  const { call } = setup('2026-02-01T00:00:00Z');
  await call('join', { name: 'Ann' }); await call('join', { name: ' ANN ' });
  await call('watch', { season, user: 'Ann', film, watched: true }); await call('watch', { season, user: 'Ann', film, watched: true });
  let s = await call('state?season=2026');
  assert.equal(s.people.length, 1); assert.equal(s.watches.length, 1);
  await call('watch', { season, user: 'Ann', film, watched: false });
  assert.equal((await call('state?season=2026')).watches.length, 0);
});
test('rejects bad input', async () => {
  const { call } = setup('2026-02-01T00:00:00Z');
  await call('join', { name: 'Ann' });
  const status = async (p, b) => (await call(p, b)).status;
  assert.equal(await status('join', { name: ' ' }), 400);
  assert.equal(await status('watch', { season, user: 'nobody', film, watched: true }), 404);
  assert.equal(await status('watch', { season: 1999, user: 'ann', film, watched: true }), 400);
  assert.equal(await status('watch', { season, user: 'ann', film: '<b>', watched: true }), 400);
  assert.equal(await status('rate', { season, user: 'ann', film, rating: 11 }), 400);
  assert.equal(await status('avatar', { user: 'ann', avatar: 'https://example.com/x.png' }), 400);
  assert.equal(await status('constructor', {}), 404);
  for (let i = 0; i < 19; i++) await call('join', { name: `p${i}` });
  assert.equal(await status('join', { name: 'one more' }), 409);
});
