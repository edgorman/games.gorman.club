output "frontend_domain" {
  description = "Custom domain bound to the environment's Cloudflare Worker"
  value       = cloudflare_workers_custom_domain.frontend.hostname
}

output "frontend_workers_dev_url" {
  description = "workers.dev address of the environment's Cloudflare Worker"
  value       = cloudflare_worker.frontend.subdomain.url
}
