# 9. The backend

## Context

Leaderboards need accounts and saved results that a browser can't change at will. The games themselves need neither, and must keep working without them. The hosting has to stay close to free.

## Decision

- **A Go service on Cloud Run with Firestore**, `services/backend`, which started as a copy of webapp-template's. An environment has it when `backend_enabled` is set in `infrastructure/config/<env>`, as staging and production do. Without it the site shows no sign-in, and its Worker answers 404 for the API.
  - `cmd/backend` reads configuration and wires the adapters. `internal/entity` holds types and rules, `internal/repository` the interfaces and the `firestore`, `google` and `devauth` adapters, and `internal/service` the HTTP layer.
- **Players sign in with Google**, on the hub's `/players/me` page. The hub's Content-Security-Policy allows Google's button, and the games' policies don't change: they share the hub's cookie.
  - The backend checks Google's token and keeps only its account number (`sub`). The email and the real name are never saved or logged, and no answer holds any of the three (ACCOUNTS-3).
- **A session is a random key** in an `HttpOnly`, `SameSite=Strict` cookie. Firestore holds the key's hash, so reading the database signs nobody in.
  - Google's own token lasts an hour, which is why it isn't the session.
  - Every environment shares one Google client, so there is one to look after. A token Google issues on staging would therefore pass in production, but it only ever signs in the person it was issued to, and sessions and data stay separate.
  - A visit moves the expiry to 90 days ahead (ACCOUNTS-4), at most once an hour to save writes. Firestore deletes expired sessions by itself.
  - `SameSite=Strict` keeps other sites from acting as a player, and `POST /session` accepts only JSON, which another site's form can't send.
  - Scripts can't see the cookie, so the hub remembers in `localStorage` that someone signed in (`games_hub_signed_in`), and asks the backend nothing for anyone else.
- **Usernames** are three random words until changed. A document named after the lower-case username, written in the same transaction as the account, keeps them unique (ACCOUNTS-1).
  - Offensive ones are refused with [go-away](https://github.com/TwiN/go-away)'s list, word by word.
- **A game hands each finished daily to `public/leaderboard.js`**, which keeps it in `localStorage` and sends it for a signed-in player only, again and again until its day has closed everywhere (RESULTS-1). The hub loads the same file to send what is waiting.
  - `internal/entity/result.go` holds what each daily accepts and how it ranks. The server can refuse the impossible, not the faked, because the games run on the player's device.
  - The first result for a game and day stands. The player's figures are kept in one `players` document, updated in the same transaction, so that a page costs a few reads and not one for every result.
- **A friends' group** has a `groups` document, a `codes` document that finds it, and a `days` document for each date with what its members did (GROUPS-1 to GROUPS-5, BOARD-1 to BOARD-3). A board is ranked when it is read, from one document for each day shown.
  - A result is copied to each of the player's groups when it is accepted, and a `starts` document records a daily that was only begun. Copying costs a few writes, and reading every member's results instead would cost many reads each time a board is opened.
  - Every read checks who is a member and when they joined, so a copy left behind is never shown. Leaving and deleting an account erase them.
  - The boards are on the hub, at `/leaderboards/<game>`. A game's menu links there, and only on a site with sign-in.
- **A player's page**, `/players/<username>`, is hidden until its owner turns it on, and search engines are told not to list it. It is also what a widget can read.
- **Only the site's Worker can call the service.** `worker/backend.js` takes every path under `/api` but the relay's, limits each address to 120 requests a minute, and signs the request, because Cloud Run admits only the `worker-<env>` account.
  - Cloudflare can't federate with Google, so that account has a key. Terraform creates it and keeps it in Secret Manager, and each deploy gives it to the Worker.
  - The key is also in the environment's Terraform state, which `github-plan` can read. It opens only this service, which still checks the player's session.
- **Limits.** One instance at most, and a monthly spend cap on Cloud Run that is set by hand ([getting started](../getting-started.md#5-turn-on-accounts)). The cap doesn't cover Firestore, which only this service reaches.
  - Point-in-time recovery is off, because it is charged for.
  - Only the database called `(default)` gets Firestore's free allowance, so that name is production's. Staging's is `stag`.
- **Scenarios run twice**, against fakes and against the Firestore emulator, because the adapters enforce rules of their own.
- **Only production is monitored**, as `infrastructure/env/monitoring.tf` has it: a `/health` check every 15 minutes, alerts on 4xx, 5xx and slow answers, and a dashboard, as in webapp-template.
  - Alerts are mailed to the repository's `ALERT_EMAIL` secret, because the repository is public. It is marked sensitive, so the plans posted on pull requests leave it out.

## Consequences

- New data an account owns must be erased in `DeleteCurrentUser` (ACCOUNTS-2). The scenario looks through every collection for what is left.
- `DEV_AUTH=true` signs in anyone who sends the token `dev`, and the service refuses to start with it outside `ENVIRONMENT=local`.
