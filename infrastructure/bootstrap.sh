#!/usr/bin/env bash
# One-command bootstrap of the hosting (docs/decisions/0005-infrastructure.md).
# The settings are in infrastructure/config/root/terraform.tfvars. Run from the repository: ./infrastructure/bootstrap.sh
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

for tool in git gcloud terraform make; do
  command -v "$tool" >/dev/null || { echo "Install $tool first." >&2; exit 1; }
done
gcloud auth application-default print-access-token >/dev/null 2>&1 \
  || { echo 'Run `gcloud auth login` and `gcloud auth application-default login` first.' >&2; exit 1; }

setting() { # setting NAME
  sed -n "s/^$1 *= *\"\(.*\)\"/\1/p" infrastructure/config/root/terraform.tfvars
}
ask_secret() { # ask_secret VAR "Question"
  local reply
  read -r -s -p "$2: " reply
  echo
  printf -v "$1" '%s' "$reply"
}

project=$(setting gcp_project_id)
repository="$(setting github_repository_owner)/$(setting github_repository_name)"
hostname=$(sed -n 's/^frontend_hostname *= *"\(.*\)"/\1/p' infrastructure/config/prod/terraform.tfvars)
echo "Bootstrapping $repository into the GCP project $project."
echo

if gcloud storage ls "gs://$project-terraform-state/root/default.tfstate" >/dev/null 2>&1; then
  echo 'infrastructure/root is already applied and its state is in the bucket. Nothing to do.'
  exit 0
fi

if ! gcloud projects describe "$project" >/dev/null 2>&1; then
  echo "Project $project doesn't exist. Billing accounts you can use:"
  gcloud billing accounts list --filter=open=true --format='table(name.basename(), displayName)'
  read -r -p 'Billing account id to create it with: ' billing
  gcloud projects create "$project"
  gcloud billing projects link "$project" --billing-account="$billing"
fi

cat <<EOF

Two tokens come next. Neither is stored in the repository: Terraform puts them in Secret Manager.

1. A fine-grained GitHub token for $repository with read and write on Variables, Contents, Pull requests,
   Workflows and Issues:
   https://github.com/settings/personal-access-tokens/new
2. A Cloudflare API token with Workers Scripts edit, plus Zone DNS edit and Workers Routes edit on $hostname's zone:
   https://dash.cloudflare.com/profile/api-tokens

EOF
ask_secret github_token 'GitHub token'
ask_secret cloudflare_token 'Cloudflare API token'

echo
echo 'Applying infrastructure/root with local state, then moving the state into its bucket...'
(cd infrastructure/root && TF_VAR_github_provider_token="$github_token" TF_VAR_cloudflare_api_token="$cloudflare_token" make init)

cat <<EOF

Done. The next merge to main deploys staging.

Install these GitHub apps on this repository only ("Only select repositories"):
  https://github.com/apps/settings          applies .github/settings.yml, which protects main
  https://github.com/apps/renovate          opens dependency updates
  https://github.com/apps/renovate-approve  approves the updates Renovate may merge by itself
EOF
