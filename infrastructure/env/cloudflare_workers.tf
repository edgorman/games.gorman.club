resource "cloudflare_worker" "frontend" {
  account_id = var.cloudflare_account_id
  name       = "${var.app_name}-${var.environment}"

  subdomain = {
    enabled          = true
    previews_enabled = false
  }
}

resource "cloudflare_workers_custom_domain" "frontend" {
  account_id = var.cloudflare_account_id
  zone_name  = var.cloudflare_zone
  hostname   = var.frontend_hostname
  service    = cloudflare_worker.frontend.name
}
