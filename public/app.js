import { hm, pct, paceText, filmPoints, rowCategories, currentSeason, countdown, progress, pace, categoryFilms, seenByAll } from './logic.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = async p => { const r = await fetch(p); if (!r.ok) throw new Error('Could not load the films'); return r.json(); };
const store = {
  get: k => { try { return localStorage.getItem(`oscar.${k}`); } catch { return null; } },
  set: (k, v) => { try { v === null ? localStorage.removeItem(`oscar.${k}`) : localStorage.setItem(`oscar.${k}`, v); } catch { /* private mode */ } }
};
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const device = store.get('device') || newId();
store.set('device', device);

let seasons, categories, season, films = [], data, clockOffset = 0;
let me = store.get('me');
const view = { sort: 'points', show: 'all', category: 'all', search: '', discuss: null };
const now = () => new Date(Date.now() + clockOffset);

async function api(name, body) {
  const headers = { 'X-Device': device, ...(body && { 'Content-Type': 'application/json' }) };
  const res = await fetch(`/api/${name}`, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'Could not reach the server');
  return out;
}

let toastTimer;
function toast(text) {
  $('#toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 4000);
}

async function refresh() {
  const year = season.year;
  const next = await api(`state?season=${year}&user=${encodeURIComponent(me || '')}`);
  if (year !== season.year) return;
  data = next;
  clockOffset = new Date(data.now) - Date.now();
  for (const p of data.platforms) { const f = films.find(x => x.id === p.film); if (f) f.platform = p.platform; }
  if (me && !data.people.some(p => p.id === me)) { me = null; store.set('me', null); }
}
async function openSeason(year) {
  const next = seasons.find(s => s.year === year), file = await load(`data/${year}.json`);
  season = next;
  films = file.films.map(f => ({ ...f, points: filmPoints(f, categories) }));
  await refresh();
  render();
}

const seen = id => new Set(data.watches.filter(w => w.person === id).map(w => w.film));
const friends = () => data.people.filter(p => p.id !== me);
const rating = (person, film) => data.ratings.find(r => r.person === person && r.film === film);
const HUES = ['#ffb48a', '#9fd3ff', '#c6e48b', '#f7a8c9', '#d9c2ff', '#8fe3d4', '#ffe08a'];
function face(p) {
  if (p.avatar) return `<img class="avatar" src="${esc(p.avatar)}" alt="${esc(p.name)}">`;
  const hue = HUES[data.people.findIndex(x => x.id === p.id) % HUES.length];
  return `<span class="avatar" style="--c:${hue}" role="img" aria-label="${esc(p.name)}">${esc([...p.name][0].toUpperCase())}</span>`;
}
const wins = f => data.revealed ? f.nominations.filter(n => n.won).length : 0;

function categoryLine(f, chosen) {
  if (!f.nominations.length) return '';
  const { shown, more } = rowCategories(f, categories, chosen);
  const won = n => data.revealed && n.won;
  const label = c => f.nominations.some(n => n.category === c.id && won(n)) ? `<span class="gold">${esc(c.name)} (won)</span>` : esc(c.name);
  // The filtered category gets its own line with its nominees; only the actual winner is marked.
  const main = shown.find(c => c.id === chosen), rest = shown.filter(c => c !== main);
  const people = main ? f.nominations.filter(n => n.category === main.id && n.who) : [];
  const lead = !main ? '' : `<span class="in"><strong>${people.length ? `${esc(main.name)}:</strong> ${people.map(n => won(n) ? `<span class="gold">${esc(n.who)} (won)</span>` : esc(n.who)).join(', ')}` : `${label(main)}</strong>`}</span>`;
  const others = [...rest.map(label), ...(more ? [`<span class="more">+${more} more</span>`] : [])].join(', ');
  return `${lead}${others ? `<span class="in">${main ? 'Also ' : ''}${others}</span>` : ''}`;
}

function filmRow(f, mine, chosen) {
  const who = friends().filter(p => data.watches.some(w => w.person === p.id && w.film === f.id));
  const n = f.nominations.length, won = wins(f);
  return `<li class="film">
    <button class="check" type="button" data-watch="${f.id}" aria-pressed="${mine.has(f.id)}" aria-label="Watched ${esc(f.title)}"><i aria-hidden="true">✓</i></button>
    <button class="open" type="button" data-film="${f.id}">
      <span><span class="name">${esc(f.title)}</span>
      <span class="meta"><span class="time">${f.runtime ? hm(f.runtime) : 'Length unknown'}</span> · ${n ? `${n} nom${n > 1 ? 's' : ''}` : 'Extra'}${won ? ` · <span class="gold">${won} won</span>` : ''}${f.platform ? ` · ${esc(f.platform)}` : ''}</span>${categoryLine(f, chosen)}</span>
      <span class="faces">${who.map(face).join('')}</span>
    </button></li>`;
}
const filmList = (list, mine, chosen) => `<ul class="films">${list.map(f => filmRow(f, mine, chosen)).join('')}</ul>`;
const waiting = () => `<p class="empty">Nominees are announced ${new Date(season.nominations).toLocaleDateString([], { month: 'long', day: 'numeric' })}. The films will show up here after that.</p>`;

const screens = {
  home() {
    const mine = seen(me), p = progress(films, mine), speed = pace(p, season.ceremony, now());
    const over = data.revealed;
    const next = films.filter(f => !mine.has(f.id)).sort((a, b) => b.points - a.points).slice(0, 3);
    const target = films.length || now() > new Date(season.nominations) ? 'ceremony' : 'nominations';
    const head = over ? `<section class="count"><h1>${season.ordinal} Academy Awards</h1><p class="soft">Ceremony held ${new Date(season.ceremony).toLocaleDateString([], { dateStyle: 'long' })}. Everyone's ratings are open.</p></section>`
      : `<section class="count"><h1 class="soft">${target === 'ceremony' ? 'Until the Oscars' : 'Until nominations'}</h1><div class="clock" id="clock" data-target="${season[target]}"></div>
        <p class="soft" style="margin-top:8px">${new Date(season[target]).toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p></section>`;
    if (!films.length) return head + waiting();
    return `${head}
      <h2>Your progress</h2>
      <section class="mine">
        <div class="big"><b>${p.count} of ${p.films}</b><span>${p.percent}% of the hours</span></div>
        <div class="bar"><i style="width:${p.percent}%"></i></div>
        <dl class="facts">
          <div><dt>Time watched</dt><dd class="time">${hm(p.minutes)}</dd></div>
          <div><dt>Time left</dt><dd class="time">${hm(p.minutesLeft)}</dd></div>
          ${speed ? `<div><dt>Pace to finish</dt><dd>${paceText(speed.filmsPerDay)}</dd></div>
          <div><dt>Time a day to finish</dt><dd class="time">${hm(Math.ceil(speed.minutesPerDay))}</dd></div>` : ''}
        </dl>
        ${p.unknownRuntimes ? `<p class="soft" style="margin-top:12px">${p.unknownRuntimes} film(s) have no length yet, so the hours are low.</p>` : ''}
      </section>
      ${friends().length ? `<h2>Friends</h2>${friends().map(f => { const q = progress(films, seen(f.id)); return `<div class="friend">${face(f)}<div><strong>${esc(f.name)}</strong><span class="soft">${q.count} films · ${hm(q.minutesLeft)} left</span></div><div class="bar" role="img" aria-label="${q.percent}% of the hours"><i style="width:${q.percent}%"></i></div></div>`; }).join('')}` : ''}
      ${next.length ? `<h2>Most points you haven't seen</h2>${filmList(next, mine)}` : ''}`;
  },
  films() {
    if (!films.length) return waiting();
    return `<h1 class="sr">Films</h1><div class="controls">
      <input id="search" type="search" placeholder="Search films" aria-label="Search films" value="${esc(view.search)}">
      <select id="category" aria-label="Category"><option value="all">All categories</option>${categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
      <select id="show" aria-label="Show"><option value="all">All films</option><option value="unseen">Not watched</option><option value="seen">Watched</option></select>
      <select id="sort" aria-label="Sort by"><option value="points">Most points</option><option value="noms">Most nominations</option><option value="short">Shortest</option><option value="long">Longest</option><option value="title">Title</option></select>
      </div><div id="results">${results()}</div>`;
  },
  discuss() {
    if (!films.length) return waiting();
    if (!friends().length) return '<p class="empty">Once a friend joins, the films you have both seen show up here.</p>';
    const ids = friends().map(p => p.id);
    view.discuss = (view.discuss || ids).filter(id => ids.includes(id));
    const list = view.discuss.length ? seenByAll(films, [me, ...view.discuss].map(seen)).sort((a, b) => b.points - a.points) : [];
    return `<h1 style="font-size:22px">Safe to discuss</h1><p class="soft" style="margin:4px 0 14px">Pick who's in the conversation.</p>
      <div class="pick">${friends().map(p => `<button type="button" class="chip" data-with="${esc(p.id)}" aria-pressed="${view.discuss.includes(p.id)}">${face(p)}${esc(p.name)}</button>`).join('')}</div>
      <h2>${view.discuss.length ? `${list.length} films you've all seen` : 'Choose at least one friend'}</h2>${filmList(list, seen(me))}`;
  },
  categories() {
    if (!films.length) return waiting();
    const sets = data.people.map(p => [p, seen(p.id)]), mine = seen(me);
    return `<h1 class="sr">Categories</h1>${categories.map(c => {
      const list = categoryFilms(films, c.id);
      return `<details data-cat="${c.id}"><summary><strong>${esc(c.name)}</strong><span class="soft">${c.points} pt${c.points > 1 ? 's' : ''}</span>
        <span class="cats">${sets.map(([p, s]) => { const n = list.filter(f => s.has(f.id)).length; return `<span class="${n === list.length ? 'done' : ''}">${face(p)}${pct(n, list.length)}%</span>`; }).join('')}</span></summary>${filmList(list, mine, c.id)}</details>`;
    }).join('')}`;
  }
};

function results() {
  const mine = seen(me), q = view.search.trim().toLowerCase();
  const order = {
    points: (a, b) => b.points - a.points, noms: (a, b) => b.nominations.length - a.nominations.length,
    short: (a, b) => (a.runtime || 1e9) - (b.runtime || 1e9), long: (a, b) => (b.runtime || 0) - (a.runtime || 0), title: () => 0
  }[view.sort];
  const list = films.filter(f => (view.show === 'all' || mine.has(f.id) === (view.show === 'seen')) && (view.category === 'all' || f.nominations.some(n => n.category === view.category)) && f.title.toLowerCase().includes(q))
    .sort((a, b) => order(a, b) || a.title.localeCompare(b.title));
  return list.length ? filmList(list, mine, view.category) : '<p class="empty">No films match.</p>';
}

function join() {
  return `<section class="count"><h1>Who's watching?</h1><p class="soft">This phone will remember you.</p></section>
    <div class="pick" style="margin:16px 0">${data.people.map(p => `<button type="button" class="chip" data-join="${esc(p.name)}">${face(p)}${esc(p.name)}</button>`).join('')}</div>
    <form id="join"><label for="name">${data.people.length ? 'New here? Add your name' : 'Your name'}</label>
    <div class="row"><input class="field" id="name" maxlength="20" required autocomplete="off"><button class="quiet">Join</button></div></form>`;
}

function render() {
  const tab = screens[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
  const open = [...document.querySelectorAll('details[open]')].map(d => d.dataset.cat);
  const focus = document.activeElement?.closest?.('[data-watch],[data-with],[data-film]');
  const key = focus && Object.entries(focus.dataset)[0], inMain = focus && $('#main').contains(focus);
  $('#season').innerHTML = seasons.map(s => `<option value="${s.year}" ${s.year === season.year ? 'selected' : ''}>${s.year} Oscars</option>`).join('');
  document.querySelectorAll('.tabs a').forEach(a => a.hash === `#${tab}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const self = data.people.find(p => p.id === me);
  $('.tabs').hidden = !self;
  $('#me').hidden = !self;
  $('#me').innerHTML = self ? face(self) : '';
  $('#main').innerHTML = self ? screens[tab]() : join();
  if ($('#sort')) { $('#sort').value = view.sort; $('#show').value = view.show; $('#category').value = view.category; }
  open.forEach(c => { const d = document.querySelector(`details[data-cat="${c}"]`); if (d) d.open = true; });
  if (inMain) $('#main').querySelector(`[data-${key[0]}="${CSS.escape(key[1])}"]`)?.focus({ preventScroll: true });
  tick();
}

function tick() {
  const el = $('#clock');
  if (!el) return;
  const c = countdown(el.dataset.target, now());
  if (!c.ms && !data.revealed && el.dataset.target === season.ceremony) { reload(); return; }
  el.innerHTML = [['days', c.days], ['hours', c.hours], ['min', c.minutes], ['sec', c.seconds]].map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
}

function filmSheet(id) {
  const f = films.find(x => x.id === id), mine = seen(me).has(id), r = rating(me, id);
  const saw = friends().filter(p => seen(p.id).has(id)), not = friends().filter(p => !seen(p.id).has(id));
  const names = l => l.map(p => esc(p.name)).join(', ');
  $('#sheet').dataset.film = id;
  $('#sheet').innerHTML = `<button class="close" type="button" data-close aria-label="Close">✕</button>
    <h1 id="sheet-title">${esc(f.title)}</h1>
    <p class="soft" style="margin-top:4px"><span class="time">${f.runtime ? hm(f.runtime) : 'Length unknown'}</span> · ${f.points} points</p>
    <button class="action ${mine ? 'on' : ''}" type="button" data-watch="${id}" aria-pressed="${mine}">${mine ? '✓ Watched' : 'Mark as watched'}</button>
    ${friends().length ? `<h2>Friends</h2>${saw.length ? `<p>Seen by ${names(saw)}</p>` : ''}${not.length ? `<p class="soft">Not yet: ${names(not)}. No spoilers.</p>` : ''}` : ''}
    ${mine ? `<h2>Your rating</h2><div class="scale">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-rate="${i + 1}" aria-pressed="${r?.rating === i + 1}" aria-label="${i + 1} out of 10">${i + 1}</button>`).join('')}</div>
      ${data.revealed ? '' : `<p class="soft" style="margin-top:8px">${r && r.rating === null ? 'You rated this on another device, so it stays hidden here. ' : ''}Friends can't see ratings until the ceremony starts.</p>`}` : ''}
    ${data.revealed && friends().some(p => rating(p.id, id)) ? `<h2>Friends' ratings</h2>${friends().filter(p => rating(p.id, id)).map(p => `<p>${esc(p.name)}: <strong class="gold">${rating(p.id, id).rating}</strong> / 10</p>`).join('')}` : ''}
    ${f.nominations.length ? `<h2>${f.nominations.length} nomination${f.nominations.length > 1 ? 's' : ''}</h2><ul class="noms">${f.nominations.map(n => `<li>${esc(categories.find(c => c.id === n.category).name)}${n.who ? ` <span class="soft">${esc(n.who)}</span>` : ''}${data.revealed && n.won ? ' <strong class="gold">Won</strong>' : ''}</li>`).join('')}</ul>` : ''}
    <form id="platform"><h2><label for="where">Where to watch</label></h2><div class="row"><input class="field" id="where" maxlength="40" value="${esc(f.platform)}" placeholder="Netflix, Prime…"><button class="quiet">Save</button></div></form>`;
}
function meSheet() {
  const self = data.people.find(p => p.id === me);
  delete $('#sheet').dataset.film;
  $('#sheet').innerHTML = `<button class="close" type="button" data-close aria-label="Close">✕</button>
    <h1 id="sheet-title">${esc(self.name)}</h1><div style="--s:96px;margin:16px 0">${face(self)}</div>
    <input type="file" id="photo" accept="image/*" hidden>
    <button class="action" type="button" data-photo>${self.avatar ? 'Change picture' : 'Add a picture'}</button>
    ${self.avatar ? '<button class="action quiet" type="button" data-nophoto>Remove picture</button>' : ''}
    <button class="action quiet" type="button" data-switch>Switch person</button>`;
}
const showSheet = () => { if (!$('#sheet').open) $('#sheet').showModal(); $('#sheet').scrollTop = 0; };

async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas'), side = Math.min(img.naturalWidth, img.naturalHeight);
    c.width = c.height = 192;
    c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 192, 192);
    return c.toDataURL('image/jpeg', .82);
  } catch { throw new Error('That picture could not be opened'); } finally { URL.revokeObjectURL(url); }
}

async function setWatched(film) {
  const had = seen(me).has(film);
  await api('watch', { season: season.year, user: me, film, watched: !had });
  await refresh();
  render();
  if ($('#sheet').open && $('#sheet').dataset.film === film) { filmSheet(film); $('#sheet [data-watch]').focus(); }
}
async function signIn(name) { me = (await api('join', { name })).id; store.set('me', me); await refresh(); render(); }
const attempt = fn => fn().catch(e => toast(e.message));
let busy = false;
const once = fn => { if (busy) return; busy = true; attempt(fn).finally(() => { busy = false; }); };

document.addEventListener('click', e => {
  if (e.target === $('#sheet')) return $('#sheet').close();
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if ('close' in d) $('#sheet').close();
  else if (b.id === 'me') { meSheet(); showSheet(); }
  else if (d.watch) once(() => setWatched(d.watch));
  else if (d.film) { filmSheet(d.film); showSheet(); }
  else if (d.join) once(() => signIn(d.join));
  else if (d.with) { view.discuss = view.discuss.includes(d.with) ? view.discuss.filter(x => x !== d.with) : [...view.discuss, d.with]; render(); }
  else if (d.rate) once(async () => {
    const film = $('#sheet').dataset.film, value = Number(d.rate);
    await api('rate', { season: season.year, user: me, film, rating: rating(me, film)?.rating === value ? null : value });
    await refresh(); filmSheet(film); $(`#sheet [data-rate="${value}"]`).focus();
  });
  else if ('photo' in d) $('#photo').click();
  else if ('nophoto' in d) once(async () => { await api('avatar', { user: me, avatar: null }); await refresh(); render(); meSheet(); });
  else if ('switch' in d) { me = null; store.set('me', null); view.discuss = null; $('#sheet').close(); render(); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'join') once(() => signIn($('#name').value));
  if (e.target.id === 'platform') once(async () => {
    await api('platform', { season: season.year, user: me, film: $('#sheet').dataset.film, platform: $('#where').value });
    await refresh(); render(); toast('Saved');
  });
});
document.addEventListener('input', e => { if (e.target.id === 'search') { view.search = e.target.value; $('#results').innerHTML = results(); } });
document.addEventListener('change', e => {
  if (e.target.id === 'season') attempt(() => openSeason(Number(e.target.value)));
  if (['sort', 'show', 'category'].includes(e.target.id)) { view[e.target.id] = e.target.value; $('#results').innerHTML = results(); }
  if (e.target.id === 'photo' && e.target.files[0]) once(async () => {
    await api('avatar', { user: me, avatar: await shrink(e.target.files[0]) }); await refresh(); render(); meSheet();
  });
});
addEventListener('hashchange', () => { if (data) { render(); scrollTo(0, 0); } });
let reloading = false;
function reload() {
  if (reloading || !data) return;
  reloading = true;
  refresh().then(() => { if (!document.activeElement?.matches('input')) render(); }).catch(() => {}).finally(() => { reloading = false; });
}
// Pick up friends' check-offs when you come back to the app.
document.addEventListener('visibilitychange', () => { if (!document.hidden) reload(); });
setInterval(tick, 1000);

(async () => {
  [seasons, categories] = await Promise.all([load('data/seasons.json'), load('data/categories.json')]);
  const { now: serverNow } = await api(`state?season=${seasons[0].year}`);
  await openSeason(currentSeason(seasons, new Date(serverNow)).year);
})().catch(e => { $('#main').innerHTML = `<p class="empty">${esc(e.message)}. Reload to try again.</p>`; });
