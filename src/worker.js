import seasons from '../public/data/seasons.json' with { type: 'json' };

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
class Bad extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const MAX_PEOPLE = 20;

const now = env => env.NOW ? new Date(env.NOW) : new Date();
const personId = name => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

function getSeason(year) {
  const season = seasons.find(s => s.year === Number(year));
  if (!season) throw new Bad('Unknown season');
  return season;
}
function filmId(id) {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,120}$/.test(id)) throw new Bad('Unknown film');
  return id;
}
async function person(env, name) {
  const row = await env.DB.prepare('SELECT id FROM people WHERE id = ?').bind(personId(name)).first();
  if (!row) throw new Bad('Pick your name first', 404);
  return row.id;
}

async function state(env, request, url) {
  const season = getSeason(url.searchParams.get('season'));
  const me = personId(url.searchParams.get('user')), device = request.headers.get('X-Device') || '';
  const revealed = now(env) >= new Date(season.ceremony);
  const [people, watches, ratings, platforms] = await env.DB.batch([
    env.DB.prepare('SELECT id, name, avatar FROM people ORDER BY created_at, id'),
    env.DB.prepare('SELECT person, film, watched_at FROM watches WHERE season = ?').bind(season.year),
    env.DB.prepare('SELECT person, film, rating, device FROM ratings WHERE season = ?').bind(season.year),
    env.DB.prepare('SELECT film, platform FROM platforms WHERE season = ?').bind(season.year)
  ]);
  return json({
    now: now(env).toISOString(), revealed,
    people: people.results, watches: watches.results, platforms: platforms.results,
    // Before the ceremony a rating's value goes only to the device that entered it.
    // Everyone else's ratings are left out entirely, including the fact that they exist.
    ratings: ratings.results
      .filter(r => revealed || r.person === me)
      .map(r => ({ person: r.person, film: r.film, rating: revealed || (device && r.device === device) ? r.rating : null }))
  });
}

const actions = {
  async join(env, b) {
    const name = String(b.name ?? '').trim().replace(/\s+/g, ' ');
    if (!name || name.length > 20) throw new Bad('Use a name of 1 to 20 characters');
    const id = personId(name);
    if (!await env.DB.prepare('SELECT id FROM people WHERE id = ?').bind(id).first()) {
      const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM people').first();
      if (n >= MAX_PEOPLE) throw new Bad('This group is full', 409);
      await env.DB.prepare('INSERT OR IGNORE INTO people (id, name) VALUES (?, ?)').bind(id, name).run();
    }
    return { id };
  },
  async watch(env, b) {
    const season = getSeason(b.season).year, film = filmId(b.film), who = await person(env, b.user);
    if (b.watched) {
      await env.DB.prepare('INSERT OR IGNORE INTO watches (season, person, film, watched_at) VALUES (?, ?, ?, ?)')
        .bind(season, who, film, now(env).toISOString()).run();
    } else {
      await env.DB.prepare('DELETE FROM watches WHERE season = ? AND person = ? AND film = ?').bind(season, who, film).run();
    }
    return {};
  },
  async rate(env, b, request) {
    const season = getSeason(b.season).year, film = filmId(b.film), who = await person(env, b.user);
    if (b.rating === null) {
      await env.DB.prepare('DELETE FROM ratings WHERE season = ? AND person = ? AND film = ?').bind(season, who, film).run();
      return {};
    }
    if (!Number.isInteger(b.rating) || b.rating < 1 || b.rating > 10) throw new Bad('Ratings go from 1 to 10');
    const device = request.headers.get('X-Device');
    if (!device || device.length > 64) throw new Bad('Missing device');
    await env.DB.prepare(`INSERT INTO ratings (season, person, film, rating, device) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (season, person, film) DO UPDATE SET rating = excluded.rating, device = excluded.device`)
      .bind(season, who, film, b.rating, device).run();
    return {};
  },
  async avatar(env, b) {
    const who = await person(env, b.user);
    if (b.avatar !== null && !(typeof b.avatar === 'string' && b.avatar.length < 60000 &&
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.avatar))) throw new Bad('That picture could not be used');
    await env.DB.prepare('UPDATE people SET avatar = ? WHERE id = ?').bind(b.avatar, who).run();
    return {};
  },
  async platform(env, b) {
    const season = getSeason(b.season).year, film = filmId(b.film);
    await person(env, b.user);
    const platform = String(b.platform ?? '').trim();
    if (platform.length > 40) throw new Bad('Keep it under 40 characters');
    await env.DB.prepare('INSERT INTO platforms (season, film, platform) VALUES (?, ?, ?) ON CONFLICT (season, film) DO UPDATE SET platform = excluded.platform')
      .bind(season, film, platform).run();
    return {};
  }
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url), name = url.pathname.replace(/^\/api\//, '');
    try {
      if (request.method === 'GET' && name === 'state') return await state(env, request, url);
      if (request.method === 'POST' && Object.hasOwn(actions, name)) {
        const text = await request.text();
        if (text.length > 70000) throw new Bad('Too large', 413);
        let body;
        try { body = JSON.parse(text); } catch { throw new Bad('Invalid request'); }
        if (!body || typeof body !== 'object') throw new Bad('Invalid request');
        return json(await actions[name](env, body, request));
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) {
      if (e instanceof Bad) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong' }, 500);
    }
  }
};
