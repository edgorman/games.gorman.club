# Getting started

## 1. Run it locally

You need [proto](https://moonrepo.dev/proto).

```sh
export MOON_BUILTIN_REGISTRY_NAMESPACE=titon PROTO_BUILTIN_REGISTRY_NAMESPACE=titon
proto install       # the pinned Node, Go, Terraform and moon
moon run :dev       # the site on http://localhost:5173
```

The `export` is needed until moon looks for its plugins at [their new address](https://moonrepo.dev/blog/titon-github-rename) by default.

`:dev` also runs the backend, on Firestore's emulator, which needs `gcloud` and Java. **Sign in** works there without Google. To try Google's button, set `GOOGLE_CLIENT_ID` for both the site and the backend.

## 2. Deploy it

You need `gcloud`, `terraform` and `make`, signed in with `gcloud auth login` and `gcloud auth application-default login`. You also need a GCP billing account, and the Cloudflare account that holds `gorman.club`.

From the repository's root:

```sh
./infrastructure/bootstrap.sh
```

The settings are already in `infrastructure/config`. If the GCP project doesn't exist, the script creates it and links billing. It then asks for two tokens, with a link to create each:

| Token | Where | Kept in |
| --- | --- | --- |
| GitHub fine-grained token | GitHub, **Personal access tokens** | Secret Manager |
| Cloudflare API token | Cloudflare, **API tokens** | Secret Manager |

It applies `infrastructure/root` with local state, then moves the state into the bucket it created ([5](decisions/0005-infrastructure.md)).

The next merge to `main` creates staging's Worker and `staging.games.gorman.club`, deploys to it and runs the smoke test. Production's come with the first release. Neither name may already have a DNS record.

Then install three GitHub apps, choosing **Only select repositories** and this repository each time:

| App | What it does |
| --- | --- |
| [Settings](https://github.com/apps/settings) | Applies `.github/settings.yml`, which protects `main` |
| [Renovate](https://github.com/apps/renovate) | Opens dependency updates ([1](decisions/0001-repository-and-toolchain.md)) |
| [Renovate Approve](https://github.com/apps/renovate-approve) | Approves the updates Renovate may merge by itself |

Every pull request needs an approval from someone other than its author. Working alone, merge your own with the admin override.

## 3. Ship to production

Merging to `main` keeps staging current and keeps a release PR open. Merging that PR tags a release and promotes the same bundle to production ([4](decisions/0004-releases-and-deploys.md)).

A PR that changes infrastructure holds the `infrastructure / applied` check until an admin comments `/apply`, which applies root and then staging. The release PR does the same for production, so its infrastructure is applied before the release is tagged ([3](decisions/0003-ci.md)). The first release always needs it, because production's Worker doesn't exist yet.

## 4. Add a game

1. Copy its finished page to `services/frontend/public/<game>/index.html`.
2. In the page, set the title to `<name in games.json> · Gorman Club Games`, link back to `/` with the same chevron as the other games, load `/theme.js` and use `siteTheme` in place of the game's own light and dark setting, load `/header.js` after it and mark the header's sound, light or dark and help buttons `data-more`, load `/menu.js` and `/menu.css` and open to the menu (the top of `menu.js` says how, and `public/letter-rip/index.html` is an example), load `/results.js` and `/results.css` in place of its own copy if it shows stats, make its TV link `#stage`, and remove what only claude.ai uses (`claude:` meta tags, `<claude-…>` elements and artifact links).
3. In `services/frontend/src/games.json`, set the game's `live` to `true`. A new game needs an entry in the list, with `daily: true` if it has a daily, its colours in `src/index.css`, an icon in `src/components/GameIcon.tsx`, and a rule in `public/_headers`.
4. Update the table in the README.
5. For a game with a daily, add what it accepts and how it ranks to `dailies` in `services/backend/internal/entity/result.go` (with a row under RESULTS-4), call `window.Leaderboard?.daily(…)` when today's daily ends (the top of `public/leaderboard.js` says how), and describe its result in `src/lib/describe.ts`. Its menu then gets the Leaderboard button, and opening today's daily from the menu tells the server it has begun.

The tests fail if a page and `games.json` disagree.

To add a group of places to State the Obvious, add it to `public/places/sets.js` and draw its map with `scripts/places-maps.mjs`, whose top says how.

To change which words Word Tiles accepts, run `scripts/word-tiles-words.mjs`, whose top says how.

To let friends join a game with a code, load `/party.js` and `/party.css`, whose top says how, and turn on its Multiplayer button by giving the menu a `multiplayer` line. Any other use of several devices loads `/room.js` and uses the relay ([7](decisions/0007-realtime.md)). `/room-demo/` is the smallest example.

## 5. Turn on accounts

An environment with `backend_enabled = true` in `infrastructure/config/<env>/terraform.tfvars` has the backend ([9](decisions/0009-backend.md)). Staging and production do. Three things are done by hand, once:

1. **The Google sign-in client**, one for every environment. In the [Google Cloud console](https://console.cloud.google.com/auth/clients?project=games-gorman-club), its type is **Web application**, and its authorised JavaScript origins list the address of each environment that has accounts, such as `https://staging.games.gorman.club`. Its client ID, which isn't a secret, is the default of `google_client_id` in `infrastructure/env/variables.tf`.
2. **The spend cap.** In [Budgets & alerts](https://console.cloud.google.com/billing/budgets), create a budget with **Spend cap enforcement** for this project and the Cloud Run service, at $5 a month. It covers both environments. If it is reached, Cloud Run stops until the next month: accounts stop working, and the games don't.
3. **The alert address.** Add an Actions secret named `ALERT_EMAIL` under the repository's [secrets](https://github.com/edgorman/games.gorman.club/settings/secrets/actions) before production's `/apply`. Without it, production's alerts mail nobody.
