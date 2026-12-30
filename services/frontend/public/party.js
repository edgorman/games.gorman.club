/* PARTY. A room for friends: starting one, joining with a code, who is here, the big screen, and playing again.
   It uses /room.js, and draws nothing of the game itself. Load party.css with it.

   Party(el, game)         el is where the starting, joining and waiting screens are drawn
   Party.open(hash)        the page is at #multiplayer, #multiplayer/BCDF or #screen/BCDF. The first two are a host or a
                           player, who both play. The last is a big screen, which only watches
   Party.close()           the page went elsewhere. Opening the same address again comes back as the same player

   game.slug, game.title
   game.days               optional: true for a game that lasts for days. Its rooms do too, and it goes on while the host is away,
                           so it must not need the host's device once it has started
   game.sync(p)            optional: something changed, on the host's or a player's device. Runs before drawing
   game.lobby(p)           HTML for each player's own choices while waiting
   game.tag(player)        text beside a name while waiting
   game.start(p)           the host pressed Start: call p.show() with the new game
   game.draw(p)            a game is on: draw it. Nothing is on when p.game is null
   game.screen(p)          draw the big screen, always. p.cast is the view of a hosted show, if that is what is on
   game.crowd(p)           optional: draw a player's device inside el during a hosted show, whose view is p.cast. Without it
                           that device can only become the big screen
   game.heard(p, id, data) optional, host only: what a player said with p.say
   game.show()             go to where location.hash says, as the page does by itself on a hashchange. p.ended is why the
                           relay ended the room: a key of Room.WHY

   p.role                  'host', 'player' or 'stage'. p.me is this player's id
   p.up                    is the game's host connected, and this device too? A shared clock means little while not
   p.players               [{ id, name, data, here, host }], the host first. data came from another device: check it
   p.game                  what the host last showed, or null. On other devices, check it too
   p.show(game, ms)        host: a new game, a change to it, or null to go back to waiting. ms sets the shared clock, null
                           stops it, and leaving it out lets it run on
   p.left()                ms on the shared clock, on every device. 0 when there is none
   p.mine(data)            this player's own part, which everybody sees. Send all of it each time
   p.say(data)             to the host only. It can be lost, so repeat it until p.game shows an answer
   p.put(html, name)       draw one <div class="pt-in"> inside el. A new name is a new screen, which starts at its top.
                           With the same name, only the parts that changed are drawn again
   p.status                why a big screen has nothing to show yet
   p.leave()

   Party.cast(slug, { heard(data, id), changed() })   for a show with one host, whose TV is on another device
     .open()   a promise: opens a room and gives it a .code      .resume()   goes on with the last one after a reload
     .send(view)      .screens   how many big screens there are  .players   the ids of the players here now
     .close()    this page only */
window.Party = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const clean = (v, most = 20) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, most) : '';
  // Whatever another device sent is only text and numbers here, even where a game forgets to escape it.
  const plain = v => typeof v === 'string' ? v.replace(/[<>]/g, '') : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [plain(k), plain(x)])) : v;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* not remembered */ } }
  };

  function Party(el, game) {
    const NAME = `games_${game.slug}_name`, LAST = `games_${game.slug}_last`, UNTIL = `games_${game.slug}_until`, bar = document.createElement('div');
    let room = null, code = '', wanted = '', note = '', busy = false, sure = false, late = false, lateT = 0, wake = null;
    let state = null, others = {}, here = { host: false, stages: 0, players: [] }, online = false, own = null, at = 0, until = 0, shown = '', parts = [];
    bar.className = 'pt-bar'; bar.setAttribute('role', 'status'); bar.hidden = true; document.body.append(bar);
    el.classList.add('pt');

    const p = {
      role: '', me: '',
      get code() { return code; }, get name() { return store.get(NAME) || (p.role === 'host' ? 'Host' : 'Player'); },
      get game() { return state?.game ?? null; }, get cast() { return state?.show ?? null; }, get ready() { return !!p.me; }, get up() { return online && here.host; }, get status() { return late ? Room.WHY.offline : 'Connecting…'; },
      get hostName() { return clean(state?.host?.name) || 'the host'; },
      get players() {
        const host = state?.host ? [{ id: 'host', name: p.hostName, data: state.host.data ?? null, here: here.host, host: true }] : [];
        return [...host, ...Object.entries(others).filter(([, d]) => clean(d?.name)).map(([id, d]) => ({ id, name: clean(d.name), data: d.data ?? null, here: here.players.includes(id), host: false }))];
      },
      show(next, ms) { state = { ...state, game: next }; if (ms !== undefined) { until = ms == null ? 0 : Date.now() + ms; store.set(UNTIL, until || null); } push(); draw(); },
      left() { return p.role === 'host' ? Math.max(0, until - Date.now()) : Math.max(0, (Number(state?.left) || 0) - (Date.now() - at)); },
      mine(data) {
        const text = JSON.stringify(data); if (text === own) return; own = text;
        if (p.role === 'host') { state = { ...state, host: { name: p.name, data } }; push(); }
        else if (p.role === 'player') { others[p.me] = { name: p.name, data }; room?.mine(others[p.me]); }
      },
      say(data) { room?.say(data); },
      put(html, name = '') {
        const box = document.createElement('template'); box.innerHTML = html;
        const next = [...box.content.firstElementChild.children], text = next.map(x => x.outerHTML), was = el.firstElementChild?.children;
        const id = el.contains(document.activeElement) && document.activeElement.id;
        if (shown === name && was?.length === next.length) next.forEach((x, i) => { if (text[i] !== parts[i]) was[i].replaceWith(x); });
        else {
          el.replaceChildren(box.content);
          if (shown !== name) { scrollTo(0, 0); const h = el.querySelector('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
        }
        shown = name; parts = text;
        if (id && document.activeElement?.id !== id) document.getElementById(id)?.focus({ preventScroll: true });
      },
      leave() { room?.leave(); room = null; close(); store.set(LAST, null); location.hash = 'multiplayer'; }
    };

    /* ---- the connection ---- */
    const push = () => room?.show({ ...state, left: until ? p.left() : null });
    function open(hash) {
      const [, as, to = ''] = /^#?(multiplayer|screen)(?:\/([A-Za-z]{4}))?$/.exec(hash) || [], next = to.toUpperCase();
      const role = !next ? '' : as === 'screen' ? 'stage' : Room.has(game.slug, 'host', next) ? 'host' : wanted === next || Room.has(game.slug, 'player', next) ? 'player' : '';
      if (room && next === code && role === p.role) return draw();
      close(); wanted = '';
      if (!role) { if (next) { note = 'Type your name to join.'; draw(next); } else draw(); return; }
      note = ''; code = next; p.role = role; if (role !== 'stage') store.set(LAST, code); until = role === 'host' ? store.get(UNTIL) || 0 : 0;
      const mine = room = Room.join({ game: game.slug, code, role, on: m => { if (mine === room) hear(m); } });
      lateT = setTimeout(() => { late = true; draw(); }, 8000);
      keepAwake(); draw();
    }
    function close() {
      room?.close(); room = null; code = ''; p.role = p.me = ''; state = null; others = {}; own = null; online = sure = late = false; clearTimeout(lateT);
      wake?.release?.().catch(() => {}); wake = null; bar.hidden = true; shown = '';
    }
    function hear(m) {
      if (m.t === 'welcome') {
        m.state = plain(m.state); m.players = plain(m.players); at = Date.now();
        const first = !p.me; clearTimeout(lateT); late = false; online = true; p.me = m.id; here = m.here;
        const before = others[m.id]; others = m.players; if (before) others[m.id] = before;
        // After a dropped connection the host's own copy is the newest, and room.js sends it again.
        if (p.role !== 'host' || first) state = m.state;
        if (p.role === 'host' && !state) { state = { host: { name: p.name, data: null }, game: null }; until = 0; push(); }
        if (p.role === 'player' && !others[m.id]) { others[m.id] = { name: p.name, data: null }; room.mine(others[m.id]); }
      }
      if (m.t === 'state') { state = plain(m.data); at = Date.now(); }
      if (m.t === 'mine') { if (m.data) others[m.id] = plain(m.data); else delete others[m.id]; }
      if (m.t === 'here') here = m.here;
      if (m.t === 'lost') online = false;
      if (m.t === 'say' && p.role === 'host') game.heard?.(p, m.id, plain(m.data));
      if (m.t === 'bye') { const why = Room.WHY[m.reason] || Room.WHY.offline; p.ended = m.reason; room = null; close(); note = why; history.replaceState(null, '', '#multiplayer'); return game.show(); }
      if (p.role === 'host' && (m.t === 'here' || m.t === 'welcome')) push(); // so that a newcomer's clock is right
      draw();
    }
    // A phone that locks drops out until it is picked up again.
    async function keepAwake() { try { if (!wake && document.visibilityState === 'visible') { const lock = await navigator.wakeLock?.request('screen'); if (!room) return void lock?.release(); wake = lock; wake?.addEventListener('release', () => { wake = null; }); } } catch { /* the phone may say no */ } }
    document.addEventListener('visibilitychange', () => { if (room && !document.hidden) keepAwake(); });

    /* ---- the screens ---- */
    function draw(prefill = '') {
      const waiting = !p.me ? '' : !online ? 'Connection lost. Trying again…' : !here.host && !(game.days && p.game) ? `Waiting for ${p.hostName} to come back.` : '';
      bar.textContent = waiting; bar.hidden = !waiting; bar.classList.toggle('pt-spin', !online);
      if (p.role === 'stage') return game.screen(p);
      if (!p.role) return home(prefill);
      if (!p.me) return p.put(`<div class="pt-in"><h1>Room ${code}</h1><p role="status" class="pt-spin">${esc(p.status)}</p><div class="pt-row"><button type="button" data-party="away">Back</button></div></div>`, 'wait');
      if (p.cast) return game.crowd && p.role === 'player' ? game.crowd(p) : p.put(`<div class="pt-in"><h1>Room ${code}</h1><p>This room is a show with one host, who asks the questions. This device can be its TV.</p><div class="pt-row"><button type="button" class="go" data-party="watch">Use as the big screen</button><button type="button" data-party="leave">Leave</button></div></div>`, 'cast');
      game.sync?.(p);
      if (p.game) game.draw(p); else lobby();
    }
    function home(prefill) {
      const last = store.get(LAST), back = last && (Room.has(game.slug, 'host', last) || Room.has(game.slug, 'player', last));
      p.put(`<div class="pt-in"><h1>Play with friends</h1><p>One of you starts a room, and the others join with its code. Everyone plays on their own phone.</p>
        <p class="pt-note${busy ? ' pt-spin' : ''}" role="status">${esc(note)}</p>
        <div class="pt-row">${back ? `<button type="button" class="go" data-party="back">Go back to room ${esc(last)}</button>` : ''}</div>
        <label for="pt-name">Your name<input id="pt-name" type="text" maxlength="20" autocomplete="nickname" value="${esc(store.get(NAME) || '')}"></label>
        <div class="pt-two"><section><h2>Start a room</h2><p>You get a code to share, and you play too.</p><button type="button" class="go" id="pt-start" data-party="start">Start a room</button></section>
        <form id="pt-form"><h2>Join a room</h2><label for="pt-code">Code<input id="pt-code" type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(prefill)}"></label>
        <button id="pt-join">Join</button></form></div>
        <section class="pt-tv"><h2>Add a big screen</h2><p>Open this page on a TV, laptop or spare phone, type the code above and press this. It only watches.</p><button type="button" data-party="screen">Use this device as the big screen</button></section></div>`, 'home' + prefill);
    }
    function lobby() {
      const all = p.players, host = p.role === 'host';
      p.put(`<div class="pt-in"><p>Room code</p><h1 class="pt-code">${code}</h1><p>Friends open ${esc(location.host + location.pathname)}, press Multiplayer and type the code. Any device can join as the big screen too.</p>
        <div class="pt-row"><button type="button" id="pt-share" data-party="share">Share a link</button></div>
        <h2>${all.length === 1 ? 'Just you so far' : `${all.length} players`}</h2>
        <ul class="pt-who">${all.map(x => `<li class="${x.here ? '' : 'away'}"><b>${esc(x.name)}</b><span>${[x.id === p.me ? 'you' : '', x.host ? 'host' : '', x.here ? '' : 'away', game.tag?.(x) || ''].filter(Boolean).map(esc).join(', ')}</span></li>`).join('')}${here.stages ? `<li><b>${here.stages === 1 ? 'Big screen' : `${here.stages} big screens`}</b><span>watching</span></li>` : ''}</ul>
        <div>${game.lobby?.(p) || ''}</div>
        ${host ? '<button type="button" class="go" id="pt-go" data-party="go">Start the game</button>' : `<p role="status">${esc(p.hostName)} starts the game.</p>`}
        <div class="pt-row"><button type="button" id="pt-leave" data-party="leave">${host ? (sure ? 'Tap again to close it for everyone' : 'Close the room') : 'Leave the room'}</button></div></div>`, 'lobby');
    }

    const value = id => document.getElementById(id)?.value || '';
    function named() { const name = clean(value('pt-name')); if (name) { store.set(NAME, name); return true; } note = 'Type your name first.'; draw(shown.slice(4)); document.getElementById('pt-name').focus(); return false; }
    function typedCode() { const c = value('pt-code').toUpperCase().replace(/[^A-Z]/g, ''); if (c.length === 4) return c; note = 'Type the four-letter code first.'; draw(shown.slice(4)); document.getElementById('pt-code').focus(); return ''; }
    const DO = {
      async start() {
        if (busy || !named()) return; busy = true; note = 'Opening a room…'; draw(shown.slice(4));
        try { location.hash = 'multiplayer/' + await Room.open(game.slug, !!game.days); } catch (error) { note = error.message; draw(shown.slice(4)); } busy = false;
      },
      join() { if (!named()) return; const c = typedCode(); if (!c) return; wanted = c; if (location.hash === '#multiplayer/' + c) open(location.hash); else location.hash = 'multiplayer/' + c; },
      screen() { const c = typedCode(); if (c) location.hash = 'screen/' + c; },
      watch() { location.hash = 'screen/' + code; },
      back() { location.hash = 'multiplayer/' + store.get(LAST); },
      away() { location.hash = 'multiplayer'; },
      go() { game.start(p); },
      leave() { if (p.role === 'host' && !sure) { sure = true; draw(); setTimeout(() => { sure = false; if (room) draw(); }, 4000); } else p.leave(); },
      async share(button) {
        const url = `${location.origin}${location.pathname}#multiplayer/${code}`;
        try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: game.title, url }); else { await navigator.clipboard.writeText(url); button.textContent = 'Link copied'; } }
        catch (error) { if (error?.name !== 'AbortError') button.textContent = url; }
      }
    };
    el.addEventListener('click', e => { const b = e.target.closest('[data-party]'); if (!b || b.disabled) return; e.stopPropagation(); DO[b.dataset.party](b); });
    el.addEventListener('submit', e => { if (e.target.id !== 'pt-form') return; e.preventDefault(); e.stopPropagation(); DO.join(); });

    return Object.assign(p, { open, close() { note = ''; close(); }, draw: () => { if (p.role) draw(); } });
  }

  Party.cast = (slug, { heard, changed }) => {
    const KEPT = `games_${slug}_tv`; let room = null, last = null;
    const c = {
      code: '', screens: 0, players: [],
      async open() { join(await Room.open(slug)); },
      resume() { const code = store.get(KEPT); if (!room && code && Room.has(slug, 'host', code)) join(code); },
      send(view) { last = view; room?.show({ show: view }); },
      close() { room?.close(); room = null; c.code = ''; c.screens = 0; c.players = []; }
    };
    function join(code) {
      c.close(); c.code = code; store.set(KEPT, code);
      const mine = room = Room.join({ game: slug, code, role: 'host', on(m) {
        if (mine !== room) return;
        if (m.t === 'say') return heard(m.data, m.id);
        if (m.t === 'welcome' || m.t === 'here') { c.screens = m.here.stages; c.players = m.here.players; }
        if (m.t === 'lost') { c.screens = 0; c.players = []; }
        if (m.t === 'bye') { room = null; c.close(); if (m.reason !== 'replaced') store.set(KEPT, null); }
        changed();
      } });
      if (last) room.show({ show: last });
      changed();
    }
    return c;
  };
  Party.clean = clean;
  return Party;
})();
