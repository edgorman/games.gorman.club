# games.gorman.club

Browser games to play alone or around a TV, served as a static site from Cloudflare. There is no build step and no backend.

## Layout

`site/` is the web root, so its folders are the site's addresses.

| Path | Address | What |
| --- | --- | --- |
| `site/index.html` | `/` | Hub that links to every game |
| `site/shared` | `/shared/` | Design tokens and the light and dark toggle |
| `site/mastermind` | `/mastermind/` | Mind Over Matter-mind (placeholder) |
| `site/millionaire` | `/millionaire/` | Who Wants to Be a Slightly Richer-aire? (placeholder) |
| `site/solitaire` | `/solitaire/` | Ace in the Browser (placeholder) |
| `site/mastermind-quiz` | `/mastermind-quiz/` | UK Mastermind Quiz (placeholder) |
| `site/jigsaw` | `/jigsaw/` | Jigsaw Piece Finder (placeholder) |
| `scripts/check.mjs` | | Checks local links, and that the hub links to every added game |
| `wrangler.jsonc` | | Cloudflare hosting configuration |

`README.md` files under `site/` aren't published (`site/.assetsignore`).

## Running it locally

```sh
npx wrangler dev         # http://localhost:8787, served the way Cloudflare serves it
node scripts/check.mjs   # what CI runs on a pull request
```

## Adding a game

For now, each game is developed outside this repository as a self-contained page (a Claude artifact) and copied in.

1. Copy its built page to `site/<game>/index.html` and delete the placeholder `README.md`.
2. In the page, set `HUB_URL` to `'/'` if it has one, and check that its TV link opens `/<game>/#stage` rather than the artifact.
3. In `site/index.html`, turn the game's card into a link and remove its "Coming soon".

## Hosting

Merging to `main` deploys `site/` to a Cloudflare Worker that serves only static files. The deploy job is skipped until this is set up:

1. Have `gorman.club` as an active zone in your Cloudflare account. If its nameservers are elsewhere, add the domain to Cloudflare and change the nameservers at the registrar.
2. Make sure `games.gorman.club` has no existing `CNAME` record. The first deploy creates the DNS record and the certificate.
3. In Cloudflare, create an API token with the **Edit Cloudflare Workers** permissions, scoped to your account and the `gorman.club` zone.
4. In this repository's **Settings > Secrets and variables > Actions**, add the token as the secret `CLOUDFLARE_API_TOKEN` and your account id as the variable `CLOUDFLARE_ACCOUNT_ID`.
5. Run the **Deploy** workflow from the **Actions** tab, or merge to `main`.

## Adding a backend later

Saved data and online multiplayer can go in a `server/` folder, as code for the same Worker: set `main` in `wrangler.jsonc` and `run_worker_first` to `["/api/*"]`. The games would then call `/api` on their own origin, with no CORS, and every other address would stay static. Durable Objects suit multiplayer rooms.
