# 5. Infrastructure

## Context

The site needs a staging and a production Worker on Cloudflare, with their domains, and no credentials stored in GitHub.

## Decision

- **`infrastructure/root` holds everything**, configured by `infrastructure/config/root`:
  - the Cloudflare Workers, `games-gorman-club-stag` and `games-gorman-club-prod`, and their domains in the `gorman.club` zone;
  - one GCP project with the Terraform state bucket, the frontend bucket and Secret Manager. Nothing a visitor uses runs there;
  - Workload Identity Federation and the Actions variables.
- **There is no `infrastructure/env` or per-environment config.** In webapp-template they hold Cloud Run, Firestore indexes and monitoring, so they come with a backend.
- **Two CI identities, all through Workload Identity Federation** limited to this repository:
  - `github-plan`: viewer and security reviewer, for any workflow.
  - `github-deploy`: applies and deploys, only from `push-commit`, `push-release`, `promote-release` and `apply-infrastructure` on `main`, matched on `workflow_ref` ([3](0003-ci.md)).
    - `apply-infrastructure` runs on a comment, with the pull request's commit checked out. An admin's `/apply` therefore runs that commit's Terraform with `github-deploy` and the stored tokens, so review a pull request's Terraform before applying it.
- **Secrets.** The GitHub PAT and the Cloudflare API token are passed once at bootstrap, then live in Secret Manager and are read by `github-deploy`. Terraform writes them with write-only arguments, so they never reach the state that `github-plan` reads. Rotating one is `gcloud secrets versions add`. Root writes the rest of what the workflows need as Actions variables, including each environment's URL (`STAGING_URL`, `PRODUCTION_URL`), which the smoke test targets.
  - Every GCP job skips until `WORKLOAD_IDENTITY_PROVIDER` exists, so pull request checks pass before bootstrap.

## Consequences

- **Bootstrap is one command**, `./infrastructure/bootstrap.sh`, and the only Terraform run by hand ([getting started](../getting-started.md)). It:
  1. Checks `gcloud`, `terraform` and `make`, and the Google sign-in.
  2. Reads the settings from `infrastructure/config/root/terraform.tfvars`, and creates the project and links billing if the project doesn't exist.
  3. Links to the two tokens and reads them: a fine-grained PAT (read and write on Variables, Contents, Pull requests, Workflows and Issues) and a Cloudflare token (Workers Scripts edit, plus zone DNS and routes edit).
  4. Runs root's `make init`, which applies with local state through an ignored `backend_override.tf`, then migrates the state into the bucket it created. It stops early when that state is already in the bucket, so a failed run can be repeated.
