# AGENTS.md

Rules for coding agents and contributors. The layout and how-tos are in the [README](README.md).

- Everything under `site/` is public, except `README.md` files. Keep notes, sources and secrets out of it.
- There is no build step. Each game is one self-contained `site/<game>/index.html`.
- Use the tokens in `site/shared/tokens.css`. A game overrides only `--field`, `--on-field`, `--accent` and their variants.
- Prefix a game's `localStorage` keys with `games_<game>_`. All the games share one origin, so they share one store.
- Never deploy by hand. Merging to `main` deploys to production.
- Run `node scripts/check.mjs` before pushing.
- Pull request titles are [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `type(scope)?: description`.
