# games.gorman.club

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](services/frontend)
[![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)](services/frontend)
[![Go](https://img.shields.io/badge/Go-1.27-00ADD8?logo=go&logoColor=white)](services/backend)
[![Terraform](https://img.shields.io/badge/Terraform-1.17-844FBA?logo=terraform&logoColor=white)](infrastructure)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](infrastructure)
[![moon](https://img.shields.io/badge/moon-2.6-6F53F3)](https://moonrepo.dev)

Browser games to play alone or around a TV, at [games.gorman.club](https://games.gorman.club). The repository follows the layout of [webapp-template](https://github.com/edgorman/webapp-template).

## Architecture

```mermaid
flowchart LR
  browser(["Browser"])
  subgraph cloudflare["Cloudflare"]
    worker["Worker (services/frontend)<br/>hub, games, sitemap"]
    relay["Worker (services/realtime)<br/>a Durable Object per room"]
  end
  subgraph gcp["GCP project"]
    backend["Cloud Run (services/backend)<br/>accounts and leaderboards"]
    firestore[("Firestore")]
    storage[("Terraform state, secrets<br/>and built bundles")]
  end
  ci["GitHub Actions"]
  browser -->|"/, /solitaire/, ..."| worker
  worker -->|"/api/rooms"| relay
  worker -->|"the rest of /api"| backend
  backend --> firestore
  ci -.->|"wrangler deploy"| cloudflare
  ci -.->|"Workload Identity"| gcp
```

## What's in here

| Path | What |
| --- | --- |
| `services/frontend` | Vite/React hub on a Cloudflare Worker, which also serves the games |
| `services/frontend/public/<game>` | A game: one self-contained page, served at `/<game>/` |
| `services/realtime` | The relay that lets a game run across devices, such as a phone and a TV |
| `services/backend` | The Go API for accounts, on Cloud Run with Firestore |
| `packages/api` | The contract between the site and that API |
| `infrastructure` | Terraform for the Workers, the backend and what the deploys need |
| `.github` | Workflows and composite actions: PR checks, staging deploy on merge, release PR and promotion to prod |
| `docs/decisions` | Why things are the way they are |

Every merge to `main` deploys to [staging.games.gorman.club](https://staging.games.gorman.club), except release-please's release PR: merging that releases to production what staging already ran. Until the hosting is [set up](docs/getting-started.md#2-deploy-it), only the PR checks run.

## Games

| Address | Game | Status |
| --- | --- | --- |
| `/millionaire/` | Who Wants to Be a Slightly Richer-aire? | Live |
| `/solitaire/` | Ace in the Browser | Live |
| `/know-it-all/` | Know It All | Live |
| `/jigsaw/` | Jigsaw Piece Finder | Live |
| `/letter-rip/` | Letter Rip | Live |
| `/crossy-mccrossword/` | Crossy McCrossword | Live |
| `/number-nook/` | Number Nook | Live |
| `/tetris/` | Block and Roll | Live |
| `/fairway-finder/` | Fairway Finder | Live |
| `/places/` | State the Obvious | Live |
| `/booster-catch/` | Booster Catch | Live |
| `/word-tiles/` | Word Tiles | Live |
| `/it-hertz/` | It Hertz | Live |
| `/room-demo/` | Room Demo | Staging only |

Each game is developed outside this repository for now and [copied in](docs/getting-started.md#4-add-a-game) as a finished page.

## Developing with moon

Rules and local setup are in [`AGENTS.md`](AGENTS.md).

[moon](https://moonrepo.dev) runs every task, and [proto](https://moonrepo.dev/proto) pins the toolchain (`.prototools`: Node, npm, Go, Terraform, moon itself).

```sh
proto install                                   # install the pinned toolchain

moon run :dev                                   # the site and its relay locally, on http://localhost:5173
moon run services/frontend:test                 # one task in one project
moon run :lint                                  # one task across every project
moon ci --base origin/main                      # everything your branch affects - what CI runs on a PR
```

## Contributing and licence

See [`CONTRIBUTING.md`](.github/CONTRIBUTING.md) and the [code of conduct](.github/CODE_OF_CONDUCT.md).

The code in this repository is [MIT-licensed](LICENSE).
