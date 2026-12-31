resource "google_artifact_registry_repository" "backend" {
  depends_on = [google_project_service.services]

  project       = google_project.project.project_id
  location      = var.gcp_region
  repository_id = "backend"
  format        = "DOCKER"

  cleanup_policies {
    id     = "keep-the-newest"
    action = "KEEP"

    most_recent_versions {
      keep_count = 10
    }
  }

  # So that a rollback finds its image.
  cleanup_policies {
    id     = "keep-releases"
    action = "KEEP"

    condition {
      tag_state    = "TAGGED"
      tag_prefixes = ["release-"]
    }
  }

  cleanup_policies {
    id     = "delete-the-rest"
    action = "DELETE"

    condition {
      tag_state = "ANY"
    }
  }
}

resource "google_storage_bucket" "frontend" {
  depends_on = [google_project_service.services]

  project                     = google_project.project.project_id
  name                        = "${var.gcp_project_id}-frontend"
  location                    = var.gcp_region
  force_destroy               = false
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  lifecycle_rule {
    condition {
      age = var.frontend_retention_days
    }

    action {
      type = "Delete"
    }
  }
}

resource "google_storage_bucket_iam_member" "frontend_github_actions_writer" {
  bucket = google_storage_bucket.frontend.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.github_deploy.email}"
}
