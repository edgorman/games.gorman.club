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

variable "frontend_hostname" {
  description = "Hostname the environment is served at"
  type        = string
}

variable "gcp_project_id" {
  description = "The app's GCP project"
  type        = string
}

variable "gcp_region" {
  description = "Region of every regional resource"
  type        = string
}

variable "backend_enabled" {
  description = "Whether the environment has the backend and its database"
  type        = bool
  default     = false
}

variable "google_client_id" {
  description = "Google OAuth client players sign in with, shared by every environment. Not a secret."
  type        = string
  default     = "812991002452-go34bngk8e3t8916sdgdq0tcp57lenvc.apps.googleusercontent.com"
}

variable "alert_email" {
  description = "Address production's alerts are mailed to, from the repository's ALERT_EMAIL secret. Empty mails nobody."
  type        = string
  default     = ""
  sensitive   = true
}
