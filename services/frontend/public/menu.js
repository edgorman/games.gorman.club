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
                           sets: [{ name, title, value, choices: [[value, label], ...], common }]. They are for solo games and go with
                           Solo, apart from a common one, which is for every mode and goes after them
   game.choose(name, value)
   game.play(mode, fresh)  mode is 'daily', 'solo' or 'multiplayer'. fresh is true for a new solo game or that second multiplayer
                           button, false to carry on with the last one if there is one
   game.leave()            back at the menu, page only
   game.letters            page only: false if M and L are not shortcuts in this game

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
  if (document.currentScript?.hasAttribute('data-page') && !modeIn(location.hash)) root.classList.add('at-menu');

  function Menu(el, game) {
    const art = document.getElementById('menu-art');
    el.classList.add('gm'); current = game;
    function draw() {
      const v = game.view(), held = el.contains(document.activeElement) && document.activeElement.dataset;
      const sets = v.sets || [], part = html => html ? `<div class="gm-part">${html}</div>` : '';
      note(v);
      const set = s => `<div class="gm-set"><span>${esc(s.title)}</span><div class="gm-picks" role="group" aria-label="${esc(s.title)}">${s.choices.map(([value, label]) =>
        `<button type="button" data-menu-set="${esc(s.name)}" data-menu-value="${esc(value)}" aria-pressed="${value === s.value}">${esc(label)}</button>`).join('')}</div></div>`;
      const mode = (name, label, note, extra = '', off = '') => `<div class="gm-mode"><button type="button" data-menu-mode="${name}" aria-describedby="gm-${name}" ${off}>${label}</button><div><p id="gm-${name}">${esc(note)}</p>${extra}</div></div>`;
      el.innerHTML = `<div class="gm-in"><h1 tabindex="-1">${esc(v.title)}</h1><p>${esc(v.text)}</p>
        ${part(v.daily && mode('daily', 'Daily', v.daily))}${part((v.resume ? mode('resume', 'Carry on', v.resume === true ? 'Your last solo game is waiting.' : v.resume) : '') + mode('solo', v.resume ? 'New solo' : 'Solo', v.solo) + sets.filter(s => !s.common).map(set).join(''))}${part(v.multiplayer !== false && mode('multiplayer', 'Multiplayer', v.multiplayer || 'Coming soon.', v.multiplayer && v.another ? `<button type="button" data-menu-mode="another">${esc(v.another)}</button>` : '', v.multiplayer ? '' : 'disabled'))}${part(sets.filter(s => s.common).map(set).join(''))}${v.more || ''}</div>
        <div class="gm-art" aria-hidden="true">${art ? art.innerHTML : ''}</div>`;
      if (held?.menuValue) [...el.querySelectorAll('[data-menu-value]')].find(b => b.dataset.menuSet === held.menuSet && b.dataset.menuValue === held.menuValue)?.focus({ preventScroll: true });
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-menu-set],[data-menu-mode]'); if (!b || b.disabled) return;
      e.stopPropagation(); // the games listen for every click on the page
      const { menuSet, menuValue, menuMode } = b.dataset;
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
    const menu = Menu(el, { ...game, play(next, fresh) { history.pushState(null, '', '#' + next); show(fresh); } });
    function show(fresh = false) {
      const at = modeIn(location.hash), next = at && at !== 'solo' && !game.view()[at] ? '' : at, was = mode; if (next === was) return;
      mode = next; document.querySelectorAll('dialog[open]').forEach(d => d.close());
      root.classList.toggle('at-menu', !next); el.hidden = !!next;
      link.href = next ? '#' : '/'; link.title = next ? 'Back to the menu' : 'All games'; link.setAttribute('aria-label', link.title);
      if (next) return game.play(next, fresh);
      if (was) game.leave?.();
      menu.draw(); if (was) { el.scrollTop = 0; scrollTo(0, 0); el.querySelector('h1').focus({ preventScroll: true }); }
    }
    addEventListener('hashchange', () => show());
    document.addEventListener('visibilitychange', () => { if (!document.hidden && isOpen()) menu.draw(); }); // it may be a new day
    Menu.at = next => { if (!mode || mode === next) return; mode = next; history.replaceState(null, '', '#' + next); };
    show();
  };
  Menu.at = () => {};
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
