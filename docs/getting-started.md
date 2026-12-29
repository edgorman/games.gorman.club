# Getting started

## 1. Run it locally

You need [proto](https://moonrepo.dev/proto).

```sh
export MOON_BUILTIN_REGISTRY_NAMESPACE=titon PROTO_BUILTIN_REGISTRY_NAMESPACE=titon
proto install       # the pinned Node, Terraform and moon
moon run :dev       # the site on http://localhost:5173
```

The `export` is needed until moon looks for its plugins at [their new address](https://moonrepo.dev/blog/titon-github-rename) by default.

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
2. In the page, set the title to `<name in games.json> · Gorman Club Games`, link back to `/` with the same chevron as the other games, load `/theme.js` and use `siteTheme` in place of the game's own light and dark setting, load `/menu.js` and `/menu.css` and open to the menu (the top of `menu.js` says how, and `public/letter-rip/index.html` is an example), load `/results.js` and `/results.css` in place of its own copy if it shows stats, make its TV link `#stage`, and remove what only claude.ai uses (`claude:` meta tags, `<claude-…>` elements and artifact links).
3. In `services/frontend/src/games.json`, set the game's `live` to `true`. A new game needs an entry in the list, with `daily: true` if it has a daily, its colours in `src/index.css`, an icon in `src/components/GameIcon.tsx`, and a rule in `public/_headers`.
4. Update the table in the README.

The tests fail if a page and `games.json` disagree.

To add a group of places to State the Obvious, add it to `public/places/sets.js` and draw its map with `scripts/places-maps.mjs`, whose top says how.

To change which words Word Tiles accepts, run `scripts/word-tiles-words.mjs`, whose top says how.

## 5. Add a backend

Playing across devices needs none: a game loads `/room.js` and uses the relay ([7](decisions/0007-realtime.md)), and `/room-demo/` is the smallest example. A game that friends join with a code also loads `/party.js` and `/party.css`, whose top says how, and turns on its Multiplayer button by giving the menu a `multiplayer` line. Saved data would need one. The template's Go API on Cloud Run brings `services/backend`, `packages/api`, more of `infrastructure/env`, and its decision records on the API contract and the backend. Give those the next free numbers here. Copy them from [webapp-template](https://github.com/edgorman/webapp-template), with the matching parts of `worker/index.js` (it can take any path under `/api` but `/api/rooms`), the workflows and `infrastructure/root`.
