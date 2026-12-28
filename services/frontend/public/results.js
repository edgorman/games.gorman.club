/* RESULTS. Stats figures, bars and result sharing, the same in every game.
   Each page that shows stats loads this file and results.css. Nothing here saves or sends anything by itself.
   Results.nums([[figure, label], ...])          up to four headline figures
   Results.bars([[label, count], ...], on, what) one bar per row; `on` is the row of the game just played
   Results.text(lines, url)                      joins a summary; url is left out when empty
   Results.send(text)                            'shared', 'copied', 'closed' or 'manual' */
window.Results = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const phone = () => !!navigator.share && matchMedia('(pointer:coarse)').matches;
  let box;
  function manual(text) { // copying is blocked: show the text so it can be selected
    if (!box) {
      box = document.createElement('dialog'); box.className = 'share-box'; box.setAttribute('aria-labelledby', 'shareH');
      box.innerHTML = '<div class="in"><h2 id="shareH">Copy your result</h2><p>Copying was blocked here, so select this text and copy it yourself.</p><textarea rows="9" readonly aria-label="Your result"></textarea><button class="btn go main" data-close>Close</button></div>';
      box.addEventListener('click', e => { if (e.target === box || e.target.closest('[data-close]')) box.close(); });
      document.body.append(box);
    }
    const t = box.querySelector('textarea'); t.value = text; box.showModal(); t.select();
  }
  return {
    nums: list => `<div class="nums">${list.map(([n, l]) => `<span><b class="num">${esc(n)}</b>${esc(l)}</span>`).join('')}</div>`,
    bars(list, on, what) {
      const top = Math.max(1, ...list.map(r => r[1]));
      return `<div class="bars" role="img" aria-label="${esc(what)}: ${esc(list.map(([l, n]) => `${l}: ${n}`).join(', '))}">${list.map(([l, n], i) => `<div class="${i === on ? 'on' : ''}"><span>${esc(l)}</span><i class="num" style="width:${n / top * 100}%">${n}</i></div>`).join('')}</div>`;
    },
    percent: (n, of) => (of ? Math.round(n / of * 100) : 0) + '%',
    text: (lines, url) => [...lines, ...(url ? ['', url] : [])].join('\n'),
    label: () => phone() ? 'Share result' : 'Copy result',
    async send(text) {
      if (phone()) try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'closed'; } // refused inside some pages: copy instead
      try { await navigator.clipboard.writeText(text); return 'copied'; } catch { manual(text); return 'manual'; }
    }
  };
})();
