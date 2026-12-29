# 8. The API contract

## Context

The backend and the site speak JSON. Hand-written routes and types on each side would agree only by convention.

## Decision

- **`packages/api/openapi.yaml` is the only place a route, body or status is declared.**
  - `oapi-codegen` (a `go tool` in `services/backend/go.mod`) generates `services/backend/internal/api`.
  - `openapi-typescript` (pinned in `packages/api`, which needs the TypeScript 5 compiler API) generates `services/frontend/src/gen`, and `openapi-fetch` makes typed calls.
  - Both outputs are committed and never hand-edited. `moon run packages/api:generate` rewrites them, and `packages/api:drift` fails on any difference.
- **An operation needs a signed-in player when it lists `security`**, read from the embedded spec at startup. `TestPublicRoutes` lists the ones that don't.
- **Every non-2xx response is `ErrorResponse`.** Its message is written for the player, because the site shows it.
- **Changes are additive.** A deploy replaces the backend before the site ([4](0004-releases-and-deploys.md)), so for a moment a new backend serves the old pages. Nothing checks this yet, because only this site calls the API. Add webapp-template's `api-breaking` check when something else does.

## Consequences

Every API change starts in `openapi.yaml`, followed by `generate`, and commits the generated code with it. The Go compiler and `tsc` reject a route either side gets wrong.
