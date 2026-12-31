---
name: steward
description: This repo's conventions for driving a pull request to green - what each required check means, how to reproduce it locally, and which failures need the user. Use when watching, fixing CI on, or answering review on a PR in this repository.
---

# Stewarding a PR in this repo

Rules live in the root `AGENTS.md` and their reasoning in `docs/decisions/`; this is only what to do. CI: `0003-ci.md`. Business rules: `0006-behaviour-contract.md`.

## Before any push

Run what CI runs, from the repo root, against `origin/main` (`git fetch origin main` first):

```text
moon ci --base origin/main
```

`moon ci` runs only what the diff affects, so a clean run on an untouched project proves nothing about it. In a cloud session `:validate` cannot run (`terraform init` needs `registry.terraform.io`), so read the CI log for it.

## Required checks

Five checks are required (`.github/settings.yml`): `ci` and `infrastructure` from `.github/workflows/pull-request.yaml`, `infrastructure / applied`, and `pr-title` and `behaviour-change` from `.github/workflows/conventions.yaml`. `ci` runs every affected moon task and ends with a summary of which failed.

| Check | What a failure means | Fix |
|---|---|---|
| `ci` → `:format` | `terraform fmt` | `terraform fmt -recursive infrastructure` |
| `ci` → `:lint`/`:typecheck`/`:build` | oxlint, `tsc`, `vite build` | Fix the code |
| `ci` → `:validate` | `terraform validate` | Fix the HCL. You can't reproduce it locally, so read the log |
| `ci` → `root:projects-covered` | A `services/*` or `packages/*` folder has no `moon.yml` | Add one, modelled on a sibling |
| `ci` → `root:markdown-lint` | A Markdown file breaks a markdownlint rule (`.markdownlint-cli2.jsonc`) | Run `npx markdownlint-cli2 "**/*.md"` and fix what it prints |
| `ci` → `packages/api:drift` | The generated code doesn't match `openapi.yaml` | `moon run packages/api:generate`, and commit the result |
| `ci` → `root:decision-links` | A Markdown file links a `docs/decisions/NNNN-*.md` that doesn't exist | Fix the link; the records are listed at the top of `AGENTS.md` |
| `ci` → `:test` | Vitest | A real failure. Root-cause it. If `games.test.ts` failed, `src/games.json` and the pages in `public/` disagree. If a scenario failed (Vitest's `features` project), the code breaks a business rule: fix the code, not the scenario |
| `pr-title` | The PR title isn't a Conventional Commit: `type(scope)?!?: description`, type one of `feat`, `fix`, `build`, `chore`, `ci`, `docs`, `perf`, `refactor`, `revert`, `style`, `test` (root `AGENTS.md`) | Edit the title. The check reruns on the edit, no push needed |
| `behaviour-change` | The diff edits or removes a line in `services/*/features` | Put the line back, or ask the user whether the rule should change. Only once they agree, add a `Behaviour-Change: <rule ID> <why>` line to the PR body. The check reruns on the edit. Local repro: `git diff -b --merge-base origin/main -- ':(glob)services/*/features/**'` |
| `infrastructure` | `moon query affected` failed because a `moon.yml` is invalid (`MOON_BASE=origin/main moon query affected` reproduces it), or `terraform init/plan` with real credentials failed | See below |
| `infrastructure / applied` | `pending` ("Planned: comment /apply"): the plan has changes nobody has applied. `failure`: the apply failed | The user comments `/apply`; it is not yours to comment. After a failure, fix the cause, push, and tell the user to comment again |

**`scan` is advisory.** It isn't a required check, but it starts from no findings, so a red one is new. Fix what the diff caused, and mention anything else in the PR (`docs/decisions/0003-ci.md`).

**Toolchain errors are not test failures.** `proto-shim: ... Permission denied (os error 13)` is the known toolchain bug that `cache: false` and `moon setup` work around in every job (`docs/decisions/0001-repository-and-toolchain.md`). If it shows up anyway, it failed before any task ran, so one re-run is allowed.

## Infrastructure plans

The plan job posts its output as a PR comment. Read it:

- Check that every change in the plan is one the diff meant. Flag any `destroy` or `replace` to the user, even when CI is green.
- `fmt`/`validate` errors: fix them.
- Plan errors (permissions, API not enabled, provider errors, state): stop and comment on the PR with the error. These need the user.
- **Never** run `terraform apply`, `wrangler` or anything else that mutates an environment. `.claude/settings.json` denies them anyway.
- A PR with infrastructure changes waits on `infrastructure / applied`. Say in the PR body that the user must comment `/apply`; on the release PR it applies prod.

## Branch and merge rules

- **Title**: a Conventional Commit (`feat(frontend): ...`, `fix(ci): ...`). PRs are squash-merged with the PR title as the commit subject, and versioning is computed from that subject. Fix a non-conforming title on a PR you opened.
- **Body**: follow `.github/PULL_REQUEST_TEMPLATE.md` (Summary, `Closes #`, Area checkboxes, Testing).
- **`strict: true`**: the branch must be up to date with `main`. When it's behind, merge `origin/main` in. Never rebase or force-push; `allow_force_pushes: false` and squash merge keep `main` linear anyway.
- **Approval**: one is required, plus a code owner's for what `.github/CODEOWNERS` lists. A push dismisses it (`docs/decisions/0003-ci.md`). Never approve or merge: a person does.
- **`required_conversation_resolution`**: resolve every thread you've addressed, and reply on any you're not changing.

## Dependency PRs

`build(deps)` PRs come from Mend's Renovate app, grouped per area (`frontend-deps`, `infrastructure-deps`, `ci-deps`). Minor, patch and digest updates merge themselves once green, unless they touch `.github` or `infrastructure`; the rest wait for a person (`docs/decisions/0001-repository-and-toolchain.md`). One that is still open has usually failed a check:

- Terraform providers: the plan comment is the review. Read it for unexpected changes.
- A pin carrying a `# renovate:` comment is bumped by Renovate's regex manager; keep the comment on the line above when you edit it.

## Never

- Skip, disable or loosen a test or check to get green, including editing a scenario to match the code, or a task's `inputs` to dodge a failure.
- Add a `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md`. Any one of them makes Claude Code stop loading `AGENTS.md`.
- Put a manifest (`package.json`, ...) at the repository root.
