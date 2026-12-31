# The backend and its database, in the environments that have them (docs/decisions/0009-backend.md).

locals {
  backend = var.backend_enabled ? 1 : 0

  # Only the database called (default) gets Firestore's free allowance, so production has it.
  firestore_database = var.environment == "prod" ? "(default)" : var.environment
}

resource "google_firestore_database" "backend" {
  count = local.backend

  name        = local.firestore_database
  location_id = var.gcp_region
  type        = "FIRESTORE_NATIVE"

  delete_protection_state = "DELETE_PROTECTION_ENABLED"
  deletion_policy         = "ABANDON"

  lifecycle {
    prevent_destroy = true
  }
}

# Deletes a session some time after it expires. The backend refuses it from the moment it does.
resource "google_firestore_field" "session_expiry" {
  count = local.backend

  database   = google_firestore_database.backend[0].name
  collection = "sessions"
  field      = "expiresAt"

  ttl_config {}
}

resource "google_service_account" "backend" {
  count = local.backend

  account_id   = "backend-${var.environment}"
  display_name = "Backend on Cloud Run (${var.environment})"
}

resource "google_project_iam_member" "backend_firestore" {
  count = local.backend

  project = var.gcp_project_id
  role    = "roles/datastore.user"
  member  = "serviceAccount:${google_service_account.backend[0].email}"

  condition {
    title      = "${var.environment}-database-only"
    expression = "resource.name == \"projects/${var.gcp_project_id}/databases/${local.firestore_database}\""
  }
}

resource "google_cloud_run_v2_service" "backend" {
  count = local.backend

  name     = "backend-${var.environment}"
  location = var.gcp_region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account = google_service_account.backend[0].email

    # One is plenty, and bounds what a flood of requests can cost.
    scaling {
      max_instance_count = 1
    }

    containers {
      # A placeholder. The deploys put the real image here.
      image = "us-docker.pkg.dev/cloudrun/container/hello"

      ports {
        container_port = 8080
      }

      env {
        name  = "ENVIRONMENT"
        value = var.environment
      }

      env {
        name  = "GOOGLE_CLIENT_ID"
        value = var.google_client_id
      }

      env {
        name  = "FIRESTORE_DATABASE"
        value = google_firestore_database.backend[0].name
      }
    }
  }

  lifecycle {
    ignore_changes = [
      template[0].containers[0].image,
      client,
      client_version,
    ]
  }
}

# The site's Worker is the only caller Cloud Run admits. Cloudflare can't federate with Google, so it has a key.
resource "google_service_account" "worker" {
  count = local.backend

  account_id   = "worker-${var.environment}"
  display_name = "Cloudflare Worker calling the backend (${var.environment})"
}

resource "google_cloud_run_v2_service_iam_member" "worker" {
  count = local.backend

  location = google_cloud_run_v2_service.backend[0].location
  name     = google_cloud_run_v2_service.backend[0].name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.worker[0].email}"
}

resource "google_service_account_key" "worker" {
  count = local.backend

  service_account_id = google_service_account.worker[0].name
}

resource "google_secret_manager_secret" "worker_key" {
  count = local.backend

  secret_id = "worker-invoker-key-${var.environment}"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "worker_key" {
  count = local.backend

  secret      = google_secret_manager_secret.worker_key[0].id
  secret_data = base64decode(google_service_account_key.worker[0].private_key)
}
