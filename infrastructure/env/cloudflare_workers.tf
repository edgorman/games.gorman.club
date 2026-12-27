# Its custom domain is attached by each deploy (.github/actions/frontend-deploy): Cloudflare refuses one
# on a Worker that has no deployment yet, as this one hasn't when it is created.
resource "cloudflare_worker" "frontend" {
  account_id = var.cloudflare_account_id
  name       = "${var.app_name}-${var.environment}"

  subdomain = {
    enabled          = true
    previews_enabled = false
  }
}
