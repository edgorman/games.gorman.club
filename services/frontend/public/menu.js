/* MENU. The screen every game opens to: Daily (if the game has one) first, then Solo with the game's own choices, then Multiplayer.
   Each game loads this file and menu.css. All it saves is which games' dailies are finished, for the hub's Daily sort.

   Menu(el, game).draw()   draws the menu inside el, for a page that has routes of its own
   Menu.page(game)         does the rest too, for a page with one <header> and one <main>. It swaps <main> for the menu,
                           keeps #daily, #solo and #multiplayer in the address, and points the header's back link at the menu while
                           playing. Such a page loads this file with data-page, so the game never shows before the menu.
   Menu.at(mode)           tells that menu that the game itself moved to 'daily' or 'solo'
   Menu.open()             is that menu showing? Clocks stop while it is

   game.view()             { title, text, sets, daily, solo, resume, multiplayer, another, more }. daily, solo and multiplayer are
                           a line about each. Without daily that mode is left out. Without multiplayer it is shown as coming soon,
                           and with multiplayer: false, for a game that will never have it, it is left out. done is true once today's
                           daily is finished. resume is a line about a
                           solo game that is waiting, or just true, and another is the label of a second multiplayer button. more is HTML that goes last.
                           Where the site has leaderboards (leaderboard.js), a game with a daily has a Leaderboard button
                           under it. leaderboard: true shows that button as coming soon where the site has none.
                           sets: [{ name, title, value, choices: [[value, label], ...], common }]. They are for solo games and go with
                           Solo, apart from a common one, which is for every mode and goes after them
   game.choose(name, value)
   game.play(mode, fresh)  mode is 'daily', 'solo' or 'multiplayer'. fresh is true for a new solo game or that second multiplayer
                           button, false to carry on with the last one if there is one
                           A day, as 2026-12-28, comes third when one was picked in the calendar. It can be today
   game.calendar           for a game whose old dailies can be played: puts an Archive button under Daily. { first, mark, streak, key, at, more }
                           first is the earliest day, mark(day) is 'won', 'late', 'lost' or nothing, and streak() the days in a row.
                           key is what those marks mean here: [['won', 'Won on the day'], ...]. at() is the day being played, if it can
                           be opened from the game, and more() is HTML for the end
   game.leave()            back at the menu, page only
   game.letters            page only: false if M and L are not shortcuts in this game

   Menu.days()             opens the calendar
   Menu.today()            the player's own date, as 2026-12-28
   Menu.random(text, at)   repeatable numbers from 0 to 1, for a daily game. Save `at` with the game to carry on after a reload */
window.Menu = (() => {
  const root = document.documentElement, ROUTE = /^#(daily|solo|multiplayer)$/, ROOM = /^#(multiplayer|screen)\/[a-z]{4}$/i; // party.js's own addresses
  const modeIn = hash => ROOM.test(hash) ? 'multiplayer' : ROUTE.exec(hash)?.[1] || '';
  let letters = true, current = null;
  const note = view => { if (!view.done) return; try {
    const KEY = 'games_dailies_done', slug = location.pathname.split('/')[1];
    localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY)), [slug]: Menu.today() }));
  } catch { /* not remembered */ } };
  document.addEventListener('visibilitychange', () => { if (document.hidden && current) note(current.view()); }); // left from the result, not the menu
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const isOpen = () => root.classList.contains('at-menu');
  const slugHere = () => location.pathname.split('/')[1];
  const begun = day => { if (!day || day === Menu.today()) window.Leaderboard?.start?.(slugHere(), Menu.today()); };
  if (document.currentScript?.hasAttribute('data-page') && !modeIn(location.hash)) root.classList.add('at-menu');

  function Menu(el, game) {
    const art = document.getElementById('menu-art');
    el.classList.add('gm'); current = game;
    addEventListener('leaderboard', () => { if (el.isConnected && !el.hidden) draw(); }, { once: true });
    function draw() {
      const v = game.view(), held = el.contains(document.activeElement) && document.activeElement.dataset;
      const sets = v.sets || [], part = html => html ? `<div class="gm-part">${html}</div>` : '';
      note(v);
      const set = s => `<div class="gm-set"><span>${esc(s.title)}</span><div class="gm-picks" role="group" aria-label="${esc(s.title)}">${s.choices.map(([value, label]) =>
        `<button type="button" data-menu-set="${esc(s.name)}" data-menu-value="${esc(value)}" aria-pressed="${value === s.value}">${esc(label)}</button>`).join('')}</div></div>`;
      const mode = (name, label, note, extra = '', off = '') => `<div class="gm-mode"><button type="button" data-menu-mode="${name}" aria-describedby="gm-${name}" ${off}>${label}</button><div><p id="gm-${name}">${esc(note)}</p>${extra}</div></div>`;
      el.innerHTML = `<div class="gm-in"><h1 tabindex="-1">${esc(v.title)}</h1><p>${esc(v.text)}</p>
        ${part(v.daily && mode('daily', 'Daily', v.daily) + (window.Leaderboard?.on?.() ? mode('leaderboard', 'Leaderboard', 'See how your friends did.') : v.leaderboard ? mode('leaderboard', 'Leaderboard', 'Coming soon.', '', 'disabled') : '') + (game.calendar ? mode('days', 'Archive', 'Play a day you missed.') : ''))}${part((v.resume ? mode('resume', 'Carry on', v.resume === true ? 'Your last solo game is waiting.' : v.resume) : '') + mode('solo', v.resume ? 'New solo' : 'Solo', v.solo) + sets.filter(s => !s.common).map(set).join(''))}${part(v.multiplayer !== false && mode('multiplayer', 'Multiplayer', v.multiplayer || 'Coming soon.', v.multiplayer && v.another ? `<button type="button" data-menu-mode="another">${esc(v.another)}</button>` : '', v.multiplayer ? '' : 'disabled'))}${part(sets.filter(s => s.common).map(set).join(''))}${v.more || ''}</div>
        <div class="gm-art" aria-hidden="true">${art ? art.innerHTML : ''}</div>`;
      const board = el.querySelector('#gm-leaderboard');
      if (board && window.Leaderboard?.on?.()) window.Leaderboard.lead?.(slugHere()).then(line => { if (line) board.textContent = line; });
      if (held?.menuValue) [...el.querySelectorAll('[data-menu-value]')].find(b => b.dataset.menuSet === held.menuSet && b.dataset.menuValue === held.menuValue)?.focus({ preventScroll: true });
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-menu-set],[data-menu-mode]'); if (!b || b.disabled) return;
      e.stopPropagation(); // the games listen for every click on the page
      const { menuSet, menuValue, menuMode } = b.dataset;
      if (menuMode === 'days') return Menu.days();
      if (menuMode === 'leaderboard') return location.assign('/leaderboards/' + slugHere());
      if (menuSet) { game.choose(menuSet, menuValue); return draw(); }
      game.play({ resume: 'solo', another: 'multiplayer' }[menuMode] || menuMode, menuMode === 'solo' || menuMode === 'another');
    });
    return { draw };
  }

  Menu.page = game => {
    const link = document.querySelector('header a[href="/"]'), el = document.createElement('div');
    let mode = null;
    letters = game.letters !== false;
    el.setAttribute('role', 'main'); link.closest('header').after(el);
    const menu = Menu(el, { ...game, play(next, fresh, day) {
      if (day && mode) game.leave?.(); // picked while playing
      if (day && mode === next) return game.play(next, fresh, day);
      history.pushState(null, '', '#' + next); show(fresh, day);
    } });
    function show(fresh = false, day) {
      const at = modeIn(location.hash), next = at && at !== 'solo' && !game.view()[at] ? '' : at, was = mode; if (next === was) return;
      mode = next; document.querySelectorAll('dialog[open]').forEach(d => d.close());
      root.classList.toggle('at-menu', !next); el.hidden = !!next;
      link.href = next ? '#' : '/'; link.title = next ? 'Back to the menu' : 'All games'; link.setAttribute('aria-label', link.title);
      if (next === 'daily') begun(day);
      if (next) return game.play(next, fresh, day);
      if (was) game.leave?.();
      menu.draw(); if (was) { el.scrollTop = 0; scrollTo(0, 0); el.querySelector('h1').focus({ preventScroll: true }); }
    }
    addEventListener('hashchange', () => show());
    document.addEventListener('visibilitychange', () => { if (!document.hidden && isOpen()) menu.draw(); }); // it may be a new day
    Menu.at = next => { if (!mode || mode === next) return; mode = next; if (next === 'daily') begun(); history.replaceState(null, '', '#' + next); };
    show();
  };
  Menu.at = () => {};

  let dates = null, month = null; // the calendar's dialog, and its [year, month]
  const keyOf = (y, m, d) => [y, m + 1, d].map(n => String(n).padStart(2, '0')).join('-');
  function drawDays() {
    const { first, mark, streak, key, at, more } = current.calendar, today = Menu.today(), on = !isOpen() && at?.() || today, run = streak(), [y, m] = month;
    const size = new Date(y, m + 1, 0).getDate(), start = new Date(y, m, 1), name = start.toLocaleDateString('en-GB', { month: 'long' }), words = Object.fromEntries(key);
    const cell = d => {
      const day = keyOf(y, m, d), is = mark(day) || '';
      return `<button type="button" data-day="${day}" class="${is}" ${day < first || day > today ? 'disabled' : ''} ${day === on ? 'aria-current="date"' : ''} aria-label="${d} ${name}${day === today ? ', today' : ''}${is ? ', ' + esc(words[is].toLowerCase()) : ''}">${d}<i></i></button>`;
    };
    dates.innerHTML = `<div><header><h2 id="gm-dates">Archive</h2><button type="button" data-shut>Close</button></header>
      <p>${run ? `Your streak is ${run} ${run === 1 ? 'day' : 'days'}. ` : ''}Pick an earlier day to play it. Only today's counts towards a streak.</p>
      <div class="gm-month"><button type="button" data-step="-1" aria-label="Month before" ${keyOf(y, m, 1) <= first ? 'disabled' : ''}>‹</button><h3 aria-live="polite">${name} ${y}</h3><button type="button" data-step="1" aria-label="Month after" ${keyOf(y, m, size) >= today ? 'disabled' : ''}>›</button></div>
      <div class="gm-cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('')}${'<span></span>'.repeat((start.getDay() + 6) % 7)}${Array.from({ length: size }, (_, i) => cell(i + 1)).join('')}</div>
      <div class="gm-key" aria-hidden="true">${key.map(([k, label]) => `<span class="${k}"><i></i>${esc(label)}</span>`).join('')}</div>${more ? `<div class="gm-extra">${more()}</div>` : ''}</div>`;
  }
  Menu.days = () => {
    if (!dates) {
      dates = document.createElement('dialog'); dates.className = 'gm-days'; dates.setAttribute('aria-labelledby', 'gm-dates'); document.body.append(dates);
      dates.addEventListener('click', e => {
        const b = e.target.closest('button'), { day, step } = b?.dataset || {};
        if (b?.closest('.gm-extra')) return dates.close(); // the game hears this click too
        e.stopPropagation();
        if (e.target === dates || b && 'shut' in b.dataset) return dates.close();
        if (day) { dates.close(); return current.play('daily', false, day); }
        if (!step) return;
        const to = new Date(month[0], month[1] + +step, 1); month = [to.getFullYear(), to.getMonth()]; drawDays();
        (dates.querySelector(`[data-step="${step}"]:enabled`) || dates.querySelector('[data-shut]')).focus();
      });
    }
    const [y, m] = (!isOpen() && current.calendar.at?.() || Menu.today()).split('-'); month = [+y, m - 1];
    drawDays(); dates.showModal();
  };
  Menu.open = isOpen;

  // The game behind the menu must not hear its keys. Sound, light or dark, and help still work.
  addEventListener('keydown', e => {
    if (!isOpen() || document.querySelector('dialog[open]')) return;
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === '?' || e.altKey || plain && letters && /^[ml]$/i.test(e.key)) return;
    e.stopImmediatePropagation();
  }, true);

  Menu.today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
  Menu.random = (text, at = { n: 0 }) => { // FNV-1a, then mulberry32, which can start from any point
    let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { const a = h + Math.imul(++at.n, 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  };
  return Menu;
})();
