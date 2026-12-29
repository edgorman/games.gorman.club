// Joins a game's devices in a room, through the relay in services/realtime (docs/decisions/0007-realtime.md).
//
//   const code = await Room.open('chess')               // whoever opens a room is its host. Throws an Error to show
//                                                      // Room.open('chess', true) keeps it open for days, once somebody has joined
//   const code = await Room.find('chess', not)         // a random round with whoever is playing: all are players, with no host.
//                                                      // `not` is the code of one to pass over
//   const room = Room.join({ game: 'chess', code, role: 'host', on: (message) => {} })
//   room.show(view)     host: what everyone sees. Only the latest is kept, so send all of it each time
//   room.mine(data)     player: their own part, which everyone sees. Only the latest is kept
//   room.say(data)      player or stage: to the host. Lost if the connection is down
//   room.leave()        for good. The host's ends the room for everyone
//   room.close()        this page only, which can come back
//   Room.has('chess', 'host', code)   is this browser that room's host, or one of its players?
//
// `on` gets the messages listed in services/realtime/worker/room.js, and {t: 'lost'} when the connection drops.
// It comes back by itself, with another 'welcome'. After 'bye' it doesn't.
(function () {
  var WHY = {
    busy: 'All rooms are busy. Try again soon.',
    'too-many': 'Too many rooms were opened from here. Try again in an hour.',
    offline: 'Could not reach the site. Check the connection and try again.',
    'no-room': 'No game has that code. Check it and try again.',
    'other-game': 'That code is for a different game.',
    'host-taken': 'Only the phone that opened the game can host it.',
    full: 'That game is full.',
    replaced: 'This game was opened in another tab.',
    ended: 'The game has ended.',
    left: 'You left the game.',
  };
  var EVERY = 150; // ms between two sends of the same thing. The relay disconnects at more than ten a second.

  // The private keys that prove, after a dropped connection or a reload, that this is the same host or player.
  // Kept here too, for a browser that refuses storage.
  var keys = {};

  function remember(store, code, key) {
    keys[store] = key ? { code: code, key: key } : null;
    try {
      if (key) localStorage.setItem(store, JSON.stringify(keys[store]));
      else localStorage.removeItem(store);
    } catch {
    }
  }

  function remembered(store, code) {
    var saved = keys[store];
    try {
      saved = saved || JSON.parse(localStorage.getItem(store));
    } catch {
    }
    return saved && saved.code === code ? saved.key : '';
  }

  function storeFor(game, role) {
    return 'games_' + game + '_room_' + role;
  }

  function has(game, role, code) {
    return !!remembered(storeFor(game, role), code);
  }

  function open(game, days) {
    return ask({ game: game, days: days }).then(function (answer) {
      remember(storeFor(game, 'host'), answer.code, answer.key);
      return answer.code;
    });
  }

  function find(game, not) {
    return ask({ game: game, random: true, not: not }).then(function (answer) {
      return answer.code;
    });
  }

  function ask(body) {
    return fetch('/api/rooms', { method: 'POST', body: JSON.stringify(body) })
      .then(function (response) {
        return response.json();
      })
      .catch(function () {
        return { error: 'offline' };
      })
      .then(function (answer) {
        if (answer.code) return answer;
        var error = new Error(WHY[answer.error] || WHY.offline);
        error.reason = answer.error;
        throw error;
      });
  }

  function join(options) {
    var code = options.code.toUpperCase().replace(/[^A-Z]/g, '');
    var store = storeFor(options.game, options.role);
    var latest = {}, timers = {}, socket, retry, alive, wait = 500, done = false, up = false;

    function connect() {
      clearTimeout(retry);
      var query = new URLSearchParams({ game: options.game, role: options.role, key: remembered(store, code) });
      var mine = (socket = new WebSocket(location.origin.replace(/^http/, 'ws') + '/api/rooms/' + (code || '-') + '?' + query));
      alive = setTimeout(drop, 10000);
      mine.onmessage = function (event) {
        if (mine !== socket) return;
        heard();
        if (event.data === 'pong') return;
        var message = JSON.parse(event.data);
        if (message.t === 'welcome') {
          up = true;
          wait = 500;
          if (message.key) remember(store, code, message.key);
          Object.keys(latest).forEach(send); // made while the connection was down
        }
        if (message.t === 'bye') {
          if (message.reason === 'ended' || message.reason === 'left' || message.reason === 'no-room') remember(store);
          stop();
        }
        options.on(message);
      };
      mine.onclose = function () {
        if (mine === socket) drop();
      };
    }

    // A dead connection can look open for minutes, so ask, and give up on it when nothing answers.
    function heard() {
      clearTimeout(alive);
      alive = setTimeout(ask, 25000);
    }
    function ask() {
      if (!up) return;
      clearTimeout(alive);
      alive = setTimeout(drop, 5000);
      socket.send('ping');
    }

    function drop() {
      if (done) return;
      var was = up, old = socket;
      up = false;
      socket = null;
      clearTimeout(alive);
      if (old) old.close();
      clearTimeout(retry);
      retry = setTimeout(connect, wait);
      wait = Math.min(wait * 2, 8000);
      if (was) options.on({ t: 'lost' });
    }

    // A phone that was locked, or lost its network, tries again at once.
    function back() {
      if (done || document.visibilityState === 'hidden') return;
      if (up) return ask();
      if (!socket) connect();
    }

    function stop() {
      done = true;
      up = false;
      clearTimeout(alive);
      clearTimeout(retry);
      removeEventListener('online', back);
      removeEventListener('pagehide', hurry);
      document.removeEventListener('visibilitychange', back);
      if (socket) socket.close();
    }

    function send(type) {
      clearTimeout(timers[type]);
      timers[type] = null;
      if (up) socket.send(JSON.stringify({ t: type, data: latest[type] }));
    }
    function keep(type) {
      var last = 0;
      return function (data) {
        latest[type] = data;
        if (timers[type]) return;
        timers[type] = setTimeout(function () {
          last = Date.now();
          send(type);
        }, Math.max(0, last + EVERY - Date.now()));
      };
    }

    // Closing the page must not lose what was about to be sent.
    function hurry() {
      Object.keys(timers).forEach(function (type) {
        if (timers[type]) send(type);
      });
    }

    addEventListener('online', back);
    addEventListener('pagehide', hurry);
    document.addEventListener('visibilitychange', back);
    connect();

    return {
      show: keep('state'),
      mine: keep('mine'),
      say: function (data) {
        if (up) socket.send(JSON.stringify({ t: 'say', data: data }));
      },
      leave: function () {
        if (up && options.role !== 'stage') socket.send(JSON.stringify({ t: options.role === 'host' ? 'end' : 'leave' }));
        remember(store);
        stop();
      },
      close: stop,
    };
  }

  window.Room = { open: open, find: find, has: has, join: join, WHY: WHY };
})();
