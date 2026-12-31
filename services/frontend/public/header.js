/* HEADER. Every game loads this, after theme.js. It keeps a game's header short:

   - the buttons marked data-more (sound, light or dark, help) go behind one ⋯ button. They stay in the page, hidden, so
     keyboard shortcuts and the game's own handlers work as before. The menu presses them.
   - on a site with accounts, the player's avatar sits at the top right and opens their page.

   A header drawn again later is picked up too. */
(() => {
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const style = document.createElement('style');
  style.textContent = `header [data-more]{display:none!important}
header .hd-face{display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:999px;background:var(--accent,#ff6b4a);color:var(--on-accent,#1d0a05);font:800 15px/1 var(--font-display,system-ui);text-transform:uppercase}
header .hd-face svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
.hd-menu{position:fixed;z-index:1000;min-width:220px;max-width:calc(100vw - 16px);padding:6px;display:flex;flex-direction:column;background:var(--surface,#161d20);color:var(--ink,#f5f8f7);border:1px solid var(--line,#303c40);border-radius:16px;box-shadow:0 10px 30px #0006}
.hd-menu button{min-height:48px;padding:0 14px;border:0;border-radius:10px;background:none;color:inherit;font:600 1rem var(--font-body,system-ui);text-align:left;cursor:pointer}
.hd-menu button:hover,.hd-menu button:focus-visible{background:var(--surface-2,#222b2f)}`;
  document.head.append(style);

  let menu = null, opener = null;
  const close = () => { if (!menu) return; menu.remove(); menu = null; opener.setAttribute('aria-expanded', 'false'); };
  function open(button, header) {
    opener = button; menu = document.createElement('div'); menu.className = 'hd-menu';
    for (const original of header.querySelectorAll('[data-more]')) {
      if (original.hidden) continue;
      const item = document.createElement('button');
      item.type = 'button'; item.textContent = original.getAttribute('aria-label') || original.title;
      item.addEventListener('click', () => { close(); original.click(); });
      menu.append(item);
    }
    menu.addEventListener('click', e => e.stopPropagation()); // the games listen for every click on the page
    // Inside an open dialog, or the whole screen, only what is within it can be seen and pressed.
    (button.closest('dialog') || document.fullscreenElement || document.body).append(menu);
    const at = button.getBoundingClientRect();
    menu.style.top = `${at.bottom + 4}px`; menu.style.right = `${Math.max(8, innerWidth - at.right)}px`;
    button.setAttribute('aria-expanded', 'true');
    menu.querySelector('button')?.focus({ preventScroll: true });
  }
  addEventListener('click', e => { if (menu && !menu.contains(e.target) && !opener.contains(e.target)) close(); }, true);
  addEventListener('keydown', e => { if (!menu || e.key !== 'Escape') return; e.stopImmediatePropagation(); e.preventDefault(); close(); opener.focus(); }, true);
  addEventListener('resize', close);
  addEventListener('hashchange', close);

  const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/></svg>';
  let site = false; // does this site have accounts?
  function face(button) {
    const signedIn = read('games_hub_signed_in') !== null, name = signedIn ? read('games_hub_name') : null;
    const label = signedIn ? 'Your page' : 'Sign in';
    button.setAttribute('aria-label', label); button.title = label;
    const circle = document.createElement('span'); circle.className = 'hd-face';
    if (name) circle.textContent = name[0]; else circle.innerHTML = PERSON;
    button.replaceChildren(circle);
  }
  const button = like => {
    const made = document.createElement('button');
    made.type = 'button'; made.className = like.className;
    return made;
  };
  function dress() {
    for (const first of document.querySelectorAll('header [data-more]')) {
      const header = first.closest('header'), bar = first.parentElement;
      if (!header.querySelector('.hd-dots')) {
        const dots = button(first);
        dots.classList.add('hd-dots'); dots.textContent = '⋯';
        dots.style.fontSize = '1.5rem';
        dots.setAttribute('aria-label', 'Sound, light or dark, and help'); dots.title = 'More'; dots.setAttribute('aria-expanded', 'false');
        dots.addEventListener('click', e => { e.stopPropagation(); if (menu) close(); else open(dots, header); });
        first.before(dots);
      }
      if (site && !header.querySelector('.hd-me')) {
        const me = button(first);
        me.classList.add('hd-me'); face(me);
        me.addEventListener('click', e => { e.stopPropagation(); location.assign('/players/me'); });
        bar.append(me);
      }
    }
  }
  const redraw = () => { for (const me of document.querySelectorAll('.hd-me')) face(me); };
  function start() {
    dress();
    new MutationObserver(dress).observe(document.body, { childList: true, subtree: true });
    fetch('/config.json').then(answer => answer.json()).then(config => {
      if (!config.googleClientId) return;
      site = true; dress();
      // The hub keeps the name. A player who signed in before it did is asked for once.
      if (read('games_hub_signed_in') === null || read('games_hub_name')) return;
      return fetch('/api/users/me').then(answer => (answer.ok ? answer.json() : null)).then(user => {
        if (user) { try { localStorage.setItem('games_hub_name', user.username); } catch { /* not kept */ } redraw(); }
      });
    }).catch(() => {});
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start); else start();
  // Back from the hub, the player may have signed in or out.
  addEventListener('pageshow', redraw);
})();
