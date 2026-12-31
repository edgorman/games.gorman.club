terraform {
  required_version = "1.17.3"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "8.12.0"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "5.30.0"
    }
  }

  backend "gcs" {
    bucket = ""
  }
}

provider "google" {
  project = var.gcp_project_id
  region  = var.gcp_region
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}
