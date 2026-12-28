// The light or dark choice, shared by the hub and every game. Each page loads this in its head, before it paints.
// Not inline in index.html: the CSP forbids inline scripts there (docs/decisions/0002-frontend.md).
(function () {
  var KEY = 'games_theme';
  var listeners = [];
  var theme = 'dark';

  function show() {
    document.documentElement.setAttribute('data-theme', theme);
    listeners.forEach(function (listener) {
      listener();
    });
  }

  function read() {
    try {
      theme = localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
    } catch {
    }
    show();
  }

  window.siteTheme = {
    get: function () {
      return theme;
    },
    toggle: function () {
      theme = theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(KEY, theme);
      } catch {
      }
      show();
    },
    subscribe: function (listener) {
      listeners.push(listener);
      return function () {
        listeners = listeners.filter(function (other) {
          return other !== listener;
        });
      };
    },
  };

  addEventListener('storage', function (event) {
    if (event.key === KEY) read();
  });
  // The browser's back button can bring a page back as it was left, with the old theme.
  addEventListener('pageshow', function (event) {
    if (event.persisted) read();
  });
  read();
})();
