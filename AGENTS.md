# AGENTS.md

Rules for coding agents and contributors. The reasons behind them are in [`docs/decisions/`](docs/decisions):

1. [Repository and toolchain](docs/decisions/0001-repository-and-toolchain.md)
2. [The frontend](docs/decisions/0002-frontend.md)
3. [Pull request checks](docs/decisions/0003-ci.md)
4. [Releases and deploys](docs/decisions/0004-releases-and-deploys.md)
5. [Infrastructure](docs/decisions/0005-infrastructure.md)
6. [The behaviour contract](docs/decisions/0006-behaviour-contract.md)
7. [Playing across devices](docs/decisions/0007-realtime.md)
8. [The API contract](docs/decisions/0008-api-contract.md)
9. [The backend](docs/decisions/0009-backend.md)

Claude Code loads this file through its `agents-md` plugin, but only while the repository has no `CLAUDE.md`.

## Structure

| Path | What it holds |
| --- | --- |
| `services/frontend` | Vite/React hub on a Cloudflare Worker with static assets |
| `services/frontend/public/<game>` | One self-contained page for each game |
| `services/frontend/src/games.json` | The list of games the hub, the sitemap and the smoke test read |
| `services/realtime` | The relay that joins a game's devices in a room: a Cloudflare Worker with Durable Objects, behind `/api/rooms` |
| `services/backend` | Go API on Cloud Run with Firestore, for accounts |
| `packages/api` | `openapi.yaml`, the contract, and the generators for both sides |
| `services/*/features` | The business rules each service enforces, as scenarios its tests run |
| `infrastructure` | Terraform: `root` once, `env` once per environment, `config/` for each (`root`, `stag`, `prod`); `bootstrap.sh` |
| `.github` | Workflows, composite actions, `settings.yml` (branch protection) |
| `docs/decisions` | The decision records |

## Commands

```sh
proto install                                   # pinned toolchain
moon ci --base origin/main                      # what CI runs on this branch
moon run :dev                                   # the site on http://localhost:5173, the relay and the backend
```

Without `moon`: `npm test && npm run lint && npm run build` in `services/frontend`, `npm test && npm run lint` in `services/realtime`, `go vet ./... && go test ./...` in `services/backend`, `terraform fmt -check -recursive infrastructure`.

The backend's tests against Firestore run only when `FIRESTORE_EMULATOR_HOST` is set, as in CI. Start an emulator with `gcloud emulators firestore start --host-port=127.0.0.1:8081`.

In a Claude Code cloud session, `.claude/hooks/session-start.sh` installs the toolchain. `infra-*:validate` can't run there (no Terraform registry).

## Rules

- Never apply or deploy by hand (`terraform apply`, `wrangler`). The workflows do it, and `.claude/settings.json` denies them. The one exception is `infrastructure/bootstrap.sh` ([5](docs/decisions/0005-infrastructure.md)).
- Everything in `services/frontend/public` is published. Keep notes, question sources and secrets out of it.
- Add a game by following [getting started](docs/getting-started.md#4-add-a-game). It stays one page that shares only the theme, the header (`header.js`), the menu, the stats code, the results code (`leaderboard.js`) and the room code (`room.js`, and `party.js` for a game with friends), and nothing in the hub depends on what is inside it ([2](docs/decisions/0002-frontend.md)).
- Prefix a game's `localStorage` keys with `games_<game>_`, because all the games share one store ([2](docs/decisions/0002-frontend.md)).
- Business rules are the scenarios in `services/*/features`. Write a new rule's scenario first and agree it with the user. Never change an existing one to make code pass; a rule the user wants changed needs a `Behaviour-Change:` line in the pull request body ([6](docs/decisions/0006-behaviour-contract.md)).
- The API is declared in `packages/api/openapi.yaml`. Run `moon run packages/api:generate` after a change, and never edit the generated code ([8](docs/decisions/0008-api-contract.md)).
- Update the README's architecture diagram when you add a service.
- Never rebuild for production; promote the commit's artifact ([4](docs/decisions/0004-releases-and-deploys.md)).
- Keep manifests with their code, never at the repository root ([1](docs/decisions/0001-repository-and-toolchain.md)).
- Never add a `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md`. Any one of them makes Claude Code ignore this file.
- Docs and comments describe the repository as it is, never how it was or what a change did.
- Comments state only what the code can't, in a line, and cite a record where one applies. A new decision gets a short record, and a changed decision is edited in its record.

## Pull requests

- Every PR title is a [Conventional Commit](https://www.conventionalcommits.org/en/v1.0.0/) subject, `type(scope)?: description`. `pr-title` enforces it, and the squash-merged subject drives release-please:
  - `feat` bumps minor.
  - `fix`, `perf`, `revert`, `build`, `chore`, `ci`, `docs` and `refactor` bump patch.
  - `style` and `test` don't release on their own.
  - `!` or a `BREAKING CHANGE:` footer bumps major.

## Claude Code

- `.claude/settings.json` enables the `ponytail`, `code-simplifier`, `feature-dev` and `google-cloud-developer` plugins.
- `.claude/skills/` has `implement-issue` (an issue to an open PR) and `steward` (a PR to green).
