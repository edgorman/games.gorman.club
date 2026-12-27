terraform {
  required_version = "1.17.3"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "5.30.0"
    }
  }

  backend "gcs" {
    bucket = ""
  }
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}
