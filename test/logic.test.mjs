import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filmPoints, currentSeason, countdown, progress, pace, seenByAll, categoryFilms, hm, paceText, rowCategories } from '../public/logic.js';
const read = p => JSON.parse(readFileSync(new URL(`../public/data/${p}.json`, import.meta.url)));
const { films } = read('2026'), categories = read('categories'), seasons = read('seasons');
const film = id => films.find(f => f.id === id);

test('points count a category once per film', () => {
  assert.equal(filmPoints(film('one-battle-after-another'), categories), 35); // two supporting actors, counted once
  assert.equal(filmPoints(film('sentimental-value'), categories), 28);
  assert.equal(filmPoints(film('frankenstein'), categories), 23);
  assert.equal(filmPoints(film('sinners'), categories), 42);
});
test('2026 data is complete', () => {
  assert.equal(films.length, 51);
  assert.equal(new Set(films.map(f => f.id)).size, 51);
  assert.ok(films.every(f => f.runtime > 0));
  for (const c of categories) assert.equal(films.flatMap(f => f.nominations).filter(n => n.category === c.id && n.won).length, c.id === 'live-short' ? 2 : 1, c.id);
  assert.equal(categoryFilms(films, 'supporting-actor').length, 4);
});
test('the next ceremony is the default season', () => {
  assert.equal(currentSeason(seasons, new Date('2026-02-20')).year, 2026);
  assert.equal(currentSeason(seasons, new Date('2026-12-27')).year, 2027);
  assert.equal(currentSeason(seasons, new Date('2030-01-01')).year, 2027);
});
test('progress, pace and countdown', () => {
  const list = [{ id: 'a', runtime: 60, nominations: [] }, { id: 'b', runtime: 180, nominations: [] }, { id: 'c', runtime: null, nominations: [] }];
  const p = progress(list, new Set(['a']));
  assert.deepEqual([p.count, p.minutesLeft, p.percent, p.unknownRuntimes], [1, 180, 25, 1]);
  const s = pace(p, '2026-03-15T00:00:00Z', new Date('2026-03-13T00:00:00Z'));
  assert.deepEqual([s.filmsPerDay, s.minutesPerDay], [1, 90]);
  assert.equal(pace(p, '2026-03-15T00:00:00Z', new Date('2026-03-16T00:00:00Z')), null);
  assert.equal(countdown('2026-03-15T00:00:00Z', new Date('2027-01-01')).ms, 0);
  assert.equal(hm(75), '1h 15m');
});
test('discuss needs everyone to have seen it', () => {
  assert.deepEqual(seenByAll([{ id: 'a' }, { id: 'b' }], [new Set(['a', 'b']), new Set(['b'])]).map(f => f.id), ['b']);
});
test('pace reads naturally above and below one film a day', () => {
  assert.deepEqual([2, 0.9, 0.3, 1 / 23].map(paceText), ['2.0 films a day', '1 film a day', '1 film every 3 days', '1 film every 23 days']);
});
test('film rows put the chosen category first and count the rest', () => {
  const ids = r => r.shown.map(c => c.id);
  const top = rowCategories(film('sinners'), categories);
  assert.deepEqual([ids(top), top.more], [['picture', 'director', 'actor', 'original'], 12]);
  const sound = rowCategories(film('sinners'), categories, 'sound');
  assert.deepEqual([ids(sound), sound.more], [['sound', 'picture', 'director', 'actor'], 12]);
  assert.equal(rowCategories(film('one-battle-after-another'), categories).more, 8); // 12 distinct categories
  assert.deepEqual(rowCategories({ nominations: [] }, categories), { shown: [], more: 0 });
});
