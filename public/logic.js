// Pure calculations shared by the screens and the tests.
const DAY = 86400000;

export const hm = min => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;
export const pct = (a, b) => b ? Math.floor(100 * a / b) : 0;

// A film counts once per category, however many nominees it has there (same as the spreadsheet).
export const filmCategories = film => [...new Set(film.nominations.map(n => n.category))];
// What a film row shows: the chosen category first, then the highest-point ones, and how many are left over.
export function rowCategories(film, categories, chosen = null, limit = 4) {
  const ids = filmCategories(film);
  const list = categories.filter(c => ids.includes(c.id))
    .sort((a, b) => (b.id === chosen) - (a.id === chosen) || b.points - a.points);
  // Never hide a single category behind "+1 more".
  const shown = list.length <= limit + 1 ? list : list.slice(0, limit);
  return { shown, more: list.length - shown.length };
}
export function filmPoints(film, categories) {
  const points = new Map(categories.map(c => [c.id, c.points]));
  return filmCategories(film).reduce((n, id) => n + points.get(id), 0);
}

// Next ceremony still to come; after the last one, the most recent season.
export const currentSeason = (seasons, now) => seasons.find(s => new Date(s.ceremony) > now) || seasons.at(-1);

export function countdown(target, now) {
  const ms = Math.max(0, new Date(target) - now);
  return { ms, days: Math.floor(ms / DAY), hours: Math.floor(ms / 3600000) % 24, minutes: Math.floor(ms / 60000) % 60, seconds: Math.floor(ms / 1000) % 60 };
}

export function progress(films, seen) {
  const total = films.reduce((n, f) => n + (f.runtime || 0), 0);
  const watched = films.filter(f => seen.has(f.id));
  const minutes = watched.reduce((n, f) => n + (f.runtime || 0), 0);
  return {
    count: watched.length, films: films.length, minutes, total,
    minutesLeft: total - minutes, percent: pct(minutes, total),
    unknownRuntimes: films.filter(f => !f.runtime).length
  };
}

export function pace(p, ceremony, now) {
  const days = (new Date(ceremony) - now) / DAY, left = p.films - p.count;
  if (days <= 0 || !left) return null;
  const d = Math.max(1, days);
  return { filmsPerDay: left / d, minutesPerDay: p.minutesLeft / d };
}

export const categoryFilms = (films, id) => films.filter(f => f.nominations.some(n => n.category === id));
export const seenByAll = (films, seenSets) => films.filter(f => seenSets.length && seenSets.every(s => s.has(f.id)));

export function paceText(filmsPerDay) {
  if (filmsPerDay >= 1) return `${filmsPerDay.toFixed(1)} films a day`;
  const days = Math.floor(1 / filmsPerDay);
  return days === 1 ? '1 film a day' : `1 film every ${days} days`;
}
