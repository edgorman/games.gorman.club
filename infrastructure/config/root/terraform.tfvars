gcp_project_id          = "games-gorman-club"
gcp_region              = "europe-west1"
app_name                = "games-gorman-club"
environments            = ["stag", "prod"]
github_repository_owner = "edgorman"
github_repository_name  = "games.gorman.club"

# Not a secret. The gorman.club zone is in this account.
cloudflare_account_id = "3d8161599481144eae472c57c1d976f5"
cloudflare_zone       = "gorman.club"
frontend_hostnames = {
  stag = "staging.games.gorman.club"
  prod = "games.gorman.club"
}

site_name = "Gorman Games Club"
