// Usage: npm run import -- 2027
// Reads nominees and runtimes from Wikipedia, applies data/manual/<year>.json, writes public/data/<year>.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { parseNominees, parseRuntime, slug } from './parse_wikipedia.mjs';

const year = Number(process.argv[2]);
const read = p => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url)));
const season = read('public/data/seasons.json').find(s => s.year === year);
if (!season) throw new Error('Give a year listed in public/data/seasons.json');
const categories = read('public/data/categories.json');

async function pages(titles) {
  const q = new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: 1, titles: titles.join('|'), format: 'json', formatversion: 2 });
  const res = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { headers: { 'User-Agent': 'oscar-tracker/0.1' } });
  if (!res.ok) throw new Error(`Wikipedia answered ${res.status}`);
  const { query } = await res.json();
  const hop = new Map([...(query.normalized || []), ...(query.redirects || [])].map(r => [r.from, r.to]));
  const text = new Map(query.pages.map(p => [p.title, p.revisions?.[0].slots.main.content || '']));
  return t => { for (let i = 0; i < 3 && hop.has(t); i++) t = hop.get(t); return text.get(t) || ''; };
}

const { films, counts } = parseNominees((await pages([season.wikipedia]))(season.wikipedia), categories);
const short = categories.filter(c => (counts[c.id] || 0) < 5).map(c => `${c.name} (${counts[c.id] || 0})`);
if (short.length) {
  console.error(`Not written. These categories have fewer than 5 nominees: ${short.join(', ')}`);
  process.exit(1);
}
const manualPath = `data/manual/${year}.json`;
const manual = existsSync(new URL(`../${manualPath}`, import.meta.url)) ? read(manualPath) : {};
for (let i = 0; i < films.length; i += 40) {
  const batch = films.slice(i, i + 40), get = await pages(batch.map(f => f.article).filter(Boolean));
  for (const f of batch) f.runtime = f.article ? parseRuntime(get(f.article)) : null;
}
const known = new Set(films.map(f => f.id));
for (const id of Object.keys(manual.films || {})) if (!known.has(id)) console.warn(`Manual entry matches no film: ${id}`);
const out = films.map(({ article, ...f }) => ({ ...f, ...manual.films?.[f.id] }));
for (const extra of manual.extras || []) out.push({ id: slug(extra.title), nominations: [], ...extra });
writeFileSync(new URL(`../public/data/${year}.json`, import.meta.url), JSON.stringify({ year, films: out }, null, 1) + '\n');
console.log(`${films.length} nominated films, ${films.reduce((n, f) => n + f.nominations.length, 0)} nominations`);
const missing = out.filter(f => !f.runtime).map(f => f.id);
if (missing.length) console.warn(`No runtime (add to ${manualPath}): ${missing.join(', ')}`);
