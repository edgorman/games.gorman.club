# 2. The frontend

## Context

The site is a hub and a set of games. The games are finished, self-contained pages, each made on its own, and more will be added. One build has to serve every environment and be crawlable.

## Decision

- **Hosting.** `services/frontend` builds to static `dist/`, served by a Cloudflare Worker with static assets.
  - `worker/index.js` runs first on every request except `/assets/*`. It serves `robots.txt` and `sitemap.xml`, and marks every host other than production `noindex` (INDEXING-1, [6](0006-behaviour-contract.md)).
- **The hub is a React app; a game is a page of its own.** `public/<game>/index.html` is copied into the build unchanged and served at `/<game>/`. The hub links to it with a plain link, outside the router.
  - A game keeps its scripts and styles in its own page, so it can be changed, replaced or removed without touching the hub or another game.
  - Four things are shared, because every copy has to stay the same: the theme (`public/theme.js`), the menu (`public/menu.js` and `public/menu.css`), how stats are drawn and results shared (`public/results.js` and `public/results.css`), and joining a room with other devices (`public/room.js`, [7](0007-realtime.md)). A change to any of them changes every game that loads it.
  - Vite's dev server gets a small plugin to serve those folders the way Cloudflare does.
- **`src/games.json` lists the games**, and the hub, the sitemap and the smoke test all read it. A game with `live: false` shows as "Coming soon". One with `stagingOnly: true` is for trying things out: production runs the same bundle, so there the hub leaves it out and the Worker refuses its page (STAGING-1, [6](0006-behaviour-contract.md)). A test fails if `live` and the pages in `public/` disagree.
- **Design tokens** are in `src/tokens.css`. Each game inlines its own copy and overrides only its field and accent colours. The hub repeats those colours on the game's card.
- **All the games share one origin**, so they share one `localStorage`. Each prefixes its keys with `games_<game>_`, apart from four games with a prefix of another name (Number Nook uses `games_sudoku_`, Fairway Finder `games_golf_`, Crossy McCrossword `games_crossword_`, Know It All `games_mastermind_quiz_`); `games_theme` and `games_dailies_done` are the keys they share. The hub's own keys, `games_hub_favourites` and `games_hub_view`, hold the favourite games and the chosen sort with its direction, so both stay in one browser. `games_hub_signed_in` says that someone signed in here ([9](0009-backend.md)).
- **The hub's sorts** are A–Z, Daily (dailies still to finish today, then finished ones, then the rest) and Favourites (favourites first). Each lists every game. Tapping the current sort again reverses it: A–Z becomes Z–A, and Daily puts the finished dailies before the ones still to finish, with the games that have no daily last either way. Favourites has no reverse. Every card always shows its star, and today's date on a calendar if it has a daily, green when finished and grey when not. A game's menu says when its daily is `done`, and `public/menu.js` keeps the date in `games_dailies_done`, so the hub reads one shared key and nothing inside a game.
- **Every game opens to the same menu.** Daily comes first, because it is the quickest way into a game. Solo follows, with the game's own choices for it, such as difficulty, and then Multiplayer. The address says where the player is (`#daily`, `#solo`, or nothing for the menu), so a reload stays in the game and Back returns to the menu. A mode a game doesn't have yet is shown but can't be pressed, and Multiplayer is left out of a game that will never have it. A game that a daily doesn't suit leaves it out, as the quiz does. A daily is made from the player's own date (`Menu.random`), so everyone gets the same one with no server. It is one attempt, always at the game's normal difficulty, and the choices on the menu are for solo games. The archive under Daily, a calendar drawn by `menu.js`, opens the dailies of earlier days. Those leave the streak alone (MENU-2, [6](0006-behaviour-contract.md)). The jigsaw helper and the room demo aren't games to start, so they have no menu.
- **State the Obvious (`public/places`) takes its places as data.** A group is an entry in `sets.js` and a map in `maps/`, drawn beforehand by `scripts/places-maps.mjs`, so the game needs no map library. It downloads the rest of the world once, and then only the map it shows.
  - `globe.js` draws the maps on a globe, which turns to each place as it is named. The globe has no names on it, because they crowd the small places. A name shows for a moment when it is typed or when its place is pressed.
  - The outlines come from sources that allow this: Natural Earth, in the public domain, and Peter Bird's plate model as converted by Hugo Ahlenius, under ODC-By, which needs the credit in the game's help.
  - Countries follow Natural Earth's British view, with Kosovo shown separately. Ground that view gives to no country, such as the Golan Heights, is plain land.
- **Booster Catch (`public/booster-catch`) keeps its flight apart from its drawing.** `engine.js` holds the conditions, the flight and the scoring, in fixed steps, so a day's landing is the same on every device and a test can fly it. A change there changes past dailies too.
- **Word Tiles (`public/word-tiles`) has a board, a mix of tiles and tile values of its own**, and doesn't use the name of any board game that is sold. Its rules and computer player are in `engine.js`.
  - `words.txt` is made by `scripts/word-tiles-words.mjs` from two lists whose licences allow it: word-list (MIT, from a CC0 list) for what counts, and SCOWL for what is common. Their notices are in `words-licence.txt`, which has to stay with it.
  - The computer uses only common words, except on Expert.
- **Light or dark is one choice for the whole site.** `public/theme.js` stores it, and the hub and every game load that file and use its `siteTheme`. A game never stores a theme of its own. In Slightly Richer-aire the TV window is the exception: its look is set from the host remote.
- **Runtime configuration.** The bundle holds nothing environment-specific. `config.json`, written next to it at deploy time, carries `siteUrl` (always production's), `siteName`, `version`, `environment`, `githubRepo` and, where there are accounts, `googleClientId` and `backendUrl`, and `src/lib/config.ts` reads it before the first render.
- **Security headers.** `public/_headers` sets a Content-Security-Policy with no inline scripts for the hub, and from another site only Google's sign-in and fonts. That is why the pre-paint theme script is its own file (`public/theme.js`).
  - A game's scripts are inline, so each game's path replaces that policy with one that allows them. A game can still load nothing from another site but Google Fonts, and can send nothing anywhere else.
- **Smoke test.** `e2e/*.e2e.ts` is a read-only Playwright smoke test that runs against staging after each deploy. It opens every live game and fails on an error in its console. `npm test` doesn't pick it up.

## Consequences

- Anything that differs per environment goes in `config.json`, not a `VITE_` variable.
- A script injected into one game could read what the others stored. Nothing sensitive goes in `localStorage`.
- A backend is reached through the Worker at `/api`, so the browser keeps calling its own origin. `/api/rooms` is the relay's ([7](0007-realtime.md)), and the rest is the backend's ([9](0009-backend.md)).
