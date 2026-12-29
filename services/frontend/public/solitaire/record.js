/* RECORD. What counts as played, won and missed. No DOM and no storage: the page passes the record in and saves it.
   record  { days: { '2026-12-28': {} once started, { on, seconds, score, moves } once won }, draw1, draw3: solo totals }
   game    the page's game state: { daily, practice, draw, counted, replay, seconds, moves }. daily is its day, practice a missed
           daily played later, counted a game already in the record, and replay a deal that was won before */
window.Record = (() => {
  const BANDS = [3, 5, 10, 15]; // minutes
  const none = () => BANDS.map(() => 0).concat(0);
  const solo = () => ({ played: 0, won: 0, streak: 0, top: 0, best: 0, time: 0, times: none() });
  const band = seconds => { const i = BANDS.findIndex(m => seconds < m * 60); return i < 0 ? BANDS.length : i; };
  const shift = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10); // a day alone is read as UTC
  const add = (t, seconds, score) => { t.won++; t.best = Math.max(t.best, score); t.time = Math.min(t.time || Infinity, seconds); t.times[band(seconds)]++; };
  const kind = game => game.daily ? 'daily' : 'draw' + game.draw;
  const fresh = () => ({ days: {}, draw1: solo(), draw3: solo() });
  const onTime = (record, day) => record.days[day]?.on === day;

  return {
    BANDS, band, kind, fresh, onTime,
    // Totals from before the split go to Draw 1, less the last daily, which has a place of its own.
    from(old, daily) {
      const record = fresh();
      if (old) record.draw1 = { ...solo(), ...old, top: old.top ?? old.streak ?? 0 };
      if (!daily?.daily || !daily.counted) return record;
      const t = record.draw1, won = daily.recorded;
      record.days[daily.daily] = won ? { on: daily.daily, seconds: daily.seconds, score: daily.score, moves: daily.moves } : {};
      t.played = Math.max(0, t.played - 1);
      if (won) { t.won = Math.max(0, t.won - 1); const i = band(daily.seconds); t.times[i] = Math.max(0, t.times[i] - 1); }
      return record;
    },
    begin(record, game) {
      if (game.practice || game.replay) return;
      if (game.daily) record.days[game.daily] ??= {}; else record[kind(game)].played++;
    },
    win(record, game, score, today) { // true for a new best
      if (game.daily) {
        const best = !game.practice && game.daily === today && score > this.daily(record, today).best;
        if (!record.days[game.daily]?.on) record.days[game.daily] = { on: today, seconds: game.seconds, score, moves: game.moves };
        return best;
      }
      if (game.replay) return false;
      const t = record[kind(game)], best = score > t.best;
      add(t, game.seconds, score); t.top = Math.max(t.top, ++t.streak);
      return best;
    },
    // A solo game swapped for a new deal. A daily has nothing to do: the day passing is what makes it a miss.
    abandon(record, game) { if (!game.daily && game.counted && !game.replay) record[kind(game)].streak = 0; },
    // The same deal from the start is the same game, and after a win it no longer counts at all.
    restarted: (game, won) => ({ ...game, replay: !!(game.replay || won) }),
    daily(record, today) {
      const t = { ...solo(), over: 0 };
      let run = 0, last = '';
      for (const day of Object.keys(record.days).sort()) {
        const d = record.days[day], won = onTime(record, day);
        if (won) { add(t, d.seconds, d.score); run = last === shift(day, -1) ? run + 1 : 1; last = day; t.top = Math.max(t.top, run); }
        t.played++;
        if (won || day < today) t.over++;
      }
      if (last >= shift(today, -1)) t.streak = run; // today can still be won
      return t;
    },
  };
})();
