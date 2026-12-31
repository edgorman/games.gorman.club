# 5. Infrastructure

## Context

The site needs a staging and a production Worker on Cloudflare, with their domains, and no credentials stored in GitHub.

## Decision

- **`infrastructure/root`** holds what exists once, configured by `config/root`:
  - one GCP project with the Terraform state bucket, the frontend bucket, the registry of backend images and Secret Manager;
  - Workload Identity Federation and the Actions variables.
- **`infrastructure/env`** is applied once per environment (`config/stag`, `config/prod`). It holds the environment's Cloudflare Worker, `games-gorman-club-<env>`, and with `backend_enabled` the backend's Cloud Run service and Firestore database ([9](0009-backend.md)). The relay's Worker doesn't: it has no address or settings of its own, so its deploy creates it ([7](0007-realtime.md)).
  - Each environment has its own state, under its own prefix in the state bucket.
  - `frontend_hostname` in `config/<env>` is the one place an address is written. The deploys and the smoke test read it from there.
- **Each deploy attaches the Worker's domain**, in the `gorman.club` zone, with `wrangler deploy --domains`. Terraform can't: Cloudflare refuses a custom domain on a Worker with no deployment (code 100124), and Terraform creates the Worker before anything is deployed to it. The deploy replaces any DNS record already at that address.
- **Two CI identities, all through Workload Identity Federation** limited to this repository:
  - `github-plan`: viewer and security reviewer, for any workflow.
  - `github-deploy`: applies and deploys, only from `push-commit`, `push-release`, `promote-release` and `apply-infrastructure` on `main`, matched on `workflow_ref` ([3](0003-ci.md)).
    - `apply-infrastructure` runs on a comment, with the pull request's commit checked out. An admin's `/apply` therefore runs that commit's Terraform with `github-deploy` and the stored tokens, so review a pull request's Terraform before applying it.
- **Secrets.** The GitHub PAT and the Cloudflare API token are passed once at bootstrap, then live in Secret Manager and are read by `github-deploy`. Terraform writes them with write-only arguments, so they never reach the state that `github-plan` reads. The Worker's key to the backend does ([9](0009-backend.md)). Rotating one is `gcloud secrets versions add`. Root writes the rest of what the workflows need as Actions variables.
  - Every GCP job skips until `WORKLOAD_IDENTITY_PROVIDER` exists, so pull request checks pass before bootstrap.

## Consequences

- **Production's Worker exists only after the first release pull request is applied** with `/apply`, and its domain only after that release is deployed ([3](0003-ci.md)).
- **Bootstrap is one command**, `./infrastructure/bootstrap.sh`, and the only Terraform run by hand ([getting started](../getting-started.md)). It:
  1. Checks `gcloud`, `terraform` and `make`, and the Google sign-in.
  2. Reads the settings from `infrastructure/config/root/terraform.tfvars`, and creates the project and links billing if the project doesn't exist.
  3. Links to the two tokens and reads them: a fine-grained PAT (read and write on Variables, Contents, Pull requests, Workflows and Issues) and a Cloudflare token (Workers Scripts edit, plus zone DNS and routes edit).
  4. Runs root's `make init`, which applies with local state through an ignored `backend_override.tf`, then migrates the state into the bucket it created. It stops early when that state is already in the bucket, so a failed run can be repeated.
