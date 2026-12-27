// Not inline in index.html: the CSP forbids inline scripts (docs/decisions/0004-frontend.md).
(function () {
  var theme = 'dark';
  try {
    if (localStorage.getItem('games_hub_theme') === 'light') theme = 'light';
  } catch {
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
