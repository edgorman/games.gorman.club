/* The rules of naming places, with no page in sight. It reads the groups in sets.js. A round is { key, set, about, title, what, map, answers, others, seconds }:
   answers are [{ id, name, keys, where }], where being the country of a capital, and others are real places that are not answers, so that a slip is never taken for one of them. */
window.Places = (() => {
  const { COUNTRIES, TERRITORIES, SETS } = window.PlaceSets;
  const PACES = { Relaxed: 2, Normal: 1, Quick: .5 };
  const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’.]/g, '').replace(/[^a-z]+/g, ' ')
    .split(' ').filter(word => word && !/^(the|of|and)$/.test(word)).map(word => word === 'st' ? 'saint' : word).join(' ');
  const place = (id, names) => ({ id, name: names[0], keys: [...new Set(names.map(plain))] });
  const country = code => place(code, (COUNTRIES[code] || TERRITORIES[code]).split('|'));
  const find = id => SETS.find(set => set.id === id);

  /** The round called `key`: a group's id, or 'borders/FRA' for one about a country. Null when there is no such round. */
  function round(key) {
    const [id, code] = String(key).split('/'), set = find(id);
    if (!set || !!set.around !== !!code || code && !Object.hasOwn(set.around, code)) return null;
    const codes = (code ? set.around[code] : set.codes)?.split(' '), about = code ? country(code).name : '';
    const answers = codes ? codes.map(country) : set.capitals ? Object.entries(set.capitals).map(([c, names]) => ({ ...place(c, names.split('|')), where: country(c).name })) : set.names.split(';').map(entry => {
      const [name, more] = entry.trim().split('=');
      const names = [name, ...(more ? more.split('|') : [])];
      return place(name.toLowerCase().replaceAll(' ', '-'), set.river ? names.flatMap(n => [n, `${n} River`, `River ${n}`]) : names);
    });
    const taken = new Set(set.capitals && answers.flatMap(p => p.keys)); // Singapore is a country and a capital, and there it is the capital
    const others = codes || set.capitals ? Object.keys(COUNTRIES).filter(c => !codes?.includes(c)).map(country).filter(p => !p.keys.some(k => taken.has(k))) : [];
    const title = about ? `Countries that border ${/^(Central|DR|Republic) /.test(about) ? 'the ' : ''}${about}` : set.title;
    return { key, set: id, about, title, what: set.what, note: set.note || '', map: `maps/${key}.json`, answers, others, seconds: Math.max(45, Math.ceil(answers.length * set.each / 15) * 15) };
  }

  /** What has been typed so far: { found }, a place; { found, rest }, whose name could still go on; or { wait } for a found name that begins another. */
  function typed(round, text, done) {
    const key = plain(text), found = key && round.answers.find(p => !done.includes(p.id) && p.keys.includes(key));
    if (!found) return {};
    const longer = p => p.keys.filter(k => k.startsWith(key) && k !== key);
    if (round.answers.some(p => p !== found && !done.includes(p.id) && longer(p).length)) return { wait: found };
    return { found, rest: longer(found).map(k => k.slice(key.length).trim()) };
  }

  /** What Enter means: { found, slip }, { again }, { other } for a real place that isn't an answer, or {}. */
  function entered(round, text, done) {
    const key = plain(text), all = [...round.answers, ...round.others], is = p => ({ ...(done.includes(p.id) ? { again: p } : round.answers.includes(p) ? { found: p } : { other: p }) });
    if (!key) return {};
    const exact = all.find(p => p.keys.includes(key));
    if (exact) return is(exact);
    const allowed = key.length > 8 ? 2 : key.length > 4 ? 1 : 0;
    let near = [], best = allowed;
    for (const p of all) {
      const d = Math.min(...p.keys.filter(k => k.length > 4).map(k => slips(key, k)));
      if (d < best) { best = d; near = [p]; } else if (d === best && allowed) near.push(p);
    }
    return near.length === 1 ? { ...is(near[0]), slip: true } : {}; // as near to two places as to one is no answer
  }

  /** How many letters are wrong, missing, extra or swapped with the next. */
  function slips(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = [Array.from({ length: b.length + 1 }, (_, j) => j)];
    for (let i = 1; i <= a.length; i++) {
      d[i] = [i];
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  /** The day's round, from a date such as 2026-12-28: a country with five or more neighbours to name. */
  function daily(date) {
    const day = Math.round(Date.parse(date + 'T00:00Z') / 864e5);
    const { id, around } = SETS.find(set => set.around), codes = Object.keys(around).filter(code => around[code].split(' ').length > 4);
    return `${id}/${codes[day * 37 % codes.length]}`; // 37 shares no factor with the number of them, so each comes up before any repeats
  }
  /** A random round of a group. `not` is the key of one to pass over. */
  function pick(id, not, random = Math.random) {
    const { around } = find(id); if (!around) return id;
    const keys = Object.keys(around).map(code => `${id}/${code}`).filter(key => key !== not);
    return keys[Math.floor(random() * keys.length)];
  }
  return { PACES, SETS, round, typed, entered, daily, pick, plain, seconds: (round, pace) => Math.round(round.seconds * PACES[pace]) };
})();
