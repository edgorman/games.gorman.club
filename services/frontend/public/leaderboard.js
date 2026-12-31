/* RESULTS. Sends a finished daily to the signed-in player's account, for their page. Nothing leaves the browser for
   anyone else (docs/decisions/0009-backend.md). The hub loads this too, to send what is waiting.

   Leaderboard.daily(game, date, result)   today's daily of that date has ended. result holds the game's own fields of
                                           packages/api/openapi.yaml's Score. It is kept, and sent until its day closes
   Leaderboard.flush()                     sends what is waiting */
window.Leaderboard ||= (() => {
  const KEY = 'games_hub_results';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const write = all => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* not kept */ } };
  const signedIn = () => { try { return localStorage.getItem('games_hub_signed_in') !== null; } catch { return false; } };
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
  const closed = date => Date.now() >= Date.parse(date) + 36 * 36e5; // the date is over everywhere
  async function send() {
    for (const [id, entry] of Object.entries(read())) {
      if (closed(entry.date)) { const all = read(); delete all[id]; write(all); continue; }
      // A result finished while signed out goes only if its owner signs in on the day.
      if (entry.sent || !signedIn() || !(entry.account || entry.date === today())) continue;
      try {
        const answer = await fetch(`/api/results/${entry.game}/${entry.date}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry.result), keepalive: true });
        if (!answer.ok && answer.status !== 400) continue; // try again later, but not what was refused
      } catch { continue; }
      const all = read(); if (all[id]) { all[id].sent = true; write(all); }
    }
  }
  let queue = Promise.resolve();
  const flush = () => (queue = queue.then(send).catch(() => {}));
  function daily(game, date, result) {
    const all = read(), id = `${game} ${date}`;
    if (!all[id]) { all[id] = { game, date, result, account: signedIn() }; write(all); } // the first result of a day stands
    return flush();
  }
  addEventListener('online', flush);
  addEventListener('pageshow', flush);
  document.addEventListener('visibilitychange', flush);
  flush();
  return { daily, flush };
})();
