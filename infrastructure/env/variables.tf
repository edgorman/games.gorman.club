variable "app_name" {
  description = "Short name of the app, prefixing the Cloudflare Worker"
  type        = string
}

variable "environment" {
  description = "Name of the environment"
  type        = string

  validation {
    condition     = contains(["stag", "prod"], var.environment)
    error_message = "environment must be stag or prod."
  }
}

variable "cloudflare_account_id" {
  description = "The id of the Cloudflare account"
  type        = string
}

variable "cloudflare_api_token" {
  description = "Cloudflare API token for the cloudflare provider"
  type        = string
  sensitive   = true
}

variable "cloudflare_zone" {
  description = "Cloudflare zone the frontend hostname lives in"
  type        = string
}

variable "frontend_hostname" {
  description = "Hostname the environment is served at"
  type        = string
}
