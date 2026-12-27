// Turns a Wikipedia "NNth Academy Awards" page's wikitext into films with nominations.
export const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/['’"]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function clean(s) {
  return s.replace(/<ref[^>]*\/>|<ref.*?<\/ref>/g, '').replace(/<[^>]+>/g, '')
    .replace(/\{\{ill\|([^|}]*)[^}]*\}\}/g, '$1').replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '').replace(/‡/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parseNominees(wikitext, categories) {
  const text = wikitext.replace(/<!--[\s\S]*?-->/g, '');
  const films = new Map(), counts = {};
  for (const part of text.split(/\{\{Award category\|[^|]*\|/).slice(1)) {
    const article = /\[\[Academy Award for ([^\]|]+)/.exec(part)?.[1];
    if (!article) throw new Error(`Unreadable category: ${part.slice(0, 80)}`);
    // Longest match first, so "Best Animated Short" never lands in a shorter name.
    const cat = [...categories].sort((a, b) => b.article.length - a.article.length)
      .find(c => article.startsWith(c.article));
    if (!cat) throw new Error(`Unknown category: ${article}`);
    counts[cat.id] = 0;
    for (const line of part.split(/\n\|\}/)[0].split('\n').slice(1)) {
      if (!line.startsWith('*') || !clean(line.replace(/^\*+/, ''))) continue;
      const bare = line.replace(/^\*+\s*/, '').replace(/<ref[^>]*\/>|<ref.*?<\/ref>/g, '');
      const m = /(?<!')''(?!')(.+?)(?<!')''(?!')|'''''(.+?)''(?!')/.exec(bare);
      if (!m) throw new Error(`No film title in ${article}: ${line}`);
      const raw = m[1] || m[2], title = clean(raw).replace(/’/g, "'"), id = slug(title);
      if (!films.has(id)) films.set(id, { id, title, article: null, nominations: [] });
      const film = films.get(id);
      film.article ||= /\[\[([^\]|]+)/.exec(raw)?.[1] || null;
      let who = null;
      if (['director', 'actor', 'actress', 'supporting-actor', 'supporting-actress'].includes(cat.id)) {
        who = clean(bare.slice(0, m.index)).replace(/\s*[–-]\s*$/, '');
      } else if (cat.id === 'song') who = /["“]([^"”]+)["”]/.exec(clean(bare))?.[1] || null;
      film.nominations.push({ category: cat.id, ...(who && { who }), ...(line.includes('‡') && { won: true }) });
      counts[cat.id]++;
    }
  }
  return { films: [...films.values()], counts };
}

export function parseRuntime(wikitext) {
  const field = /\|\s*runtime\s*=\s*([^\n]+)/.exec(wikitext)?.[1] || '';
  const m = /(\d+)\s*(?:minutes|mins?\b)/.exec(field) || /\{\{[^}]*?(\d{1,3})[^}]*\}\}/.exec(field);
  return m ? Number(m[1]) : null;
}
