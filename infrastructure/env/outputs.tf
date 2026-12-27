output "frontend_domain" {
  description = "Custom domain the deploys attach to the environment's Cloudflare Worker"
  value       = var.frontend_hostname
}

output "frontend_workers_dev_url" {
  description = "workers.dev address of the environment's Cloudflare Worker"
  value       = cloudflare_worker.frontend.subdomain.url
}
