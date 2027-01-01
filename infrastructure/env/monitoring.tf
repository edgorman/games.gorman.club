# Production's monitoring (docs/decisions/0009-backend.md): a health check and a dashboard. It mails nobody.

locals {
  service_names = { for service in google_cloud_run_v2_service.backend : "backend" => service.name if var.environment == "prod" }
}

resource "google_monitoring_uptime_check_config" "health" {
  for_each = local.service_names

  display_name = "${local.service_names[each.key]} health"
  timeout      = "10s"
  period       = "900s"

  monitored_resource {
    type = "cloud_run_revision"

    labels = {
      project_id   = var.gcp_project_id
      service_name = each.value
      location     = var.gcp_region
    }
  }

  http_check {
    service_agent_authentication {
      type = "OIDC_TOKEN"
    }

    path           = "/health"
    port           = 443
    use_ssl        = true
    request_method = "GET"

    accepted_response_status_codes {
      status_class = "STATUS_CLASS_2XX"
    }
  }

  content_matchers {
    content = "\"status\":\"ok\""
    matcher = "CONTAINS_STRING"
  }

  lifecycle {
    # Google adds these two labels itself. Without this, every later plan replaces the check.
    ignore_changes = [
      monitored_resource[0].labels["configuration_name"],
      monitored_resource[0].labels["revision_name"],
    ]
  }
}

resource "google_monitoring_dashboard" "service" {
  for_each = local.service_names

  dashboard_json = jsonencode({
    displayName = each.value
    mosaicLayout = {
      columns = 12
      tiles = [for i, widget in [
        {
          title = "Requests by response class"
          xyChart = {
            dataSets = [{
              plotType   = "STACKED_BAR"
              targetAxis = "Y1"
              timeSeriesQuery = {
                timeSeriesFilter = {
                  filter = join(" AND ", [
                    "metric.type=\"run.googleapis.com/request_count\"",
                    "resource.type=\"cloud_run_revision\"",
                    "resource.label.service_name=\"${each.value}\"",
                  ])
                  aggregation = {
                    alignmentPeriod    = "300s"
                    perSeriesAligner   = "ALIGN_DELTA"
                    crossSeriesReducer = "REDUCE_SUM"
                    groupByFields      = ["metric.label.response_code_class"]
                  }
                }
              }
            }]
          }
        },
        {
          title = "95th percentile latency (ms)"
          xyChart = {
            dataSets = [{
              plotType   = "LINE"
              targetAxis = "Y1"
              timeSeriesQuery = {
                timeSeriesFilter = {
                  filter = join(" AND ", [
                    "metric.type=\"run.googleapis.com/request_latencies\"",
                    "resource.type=\"cloud_run_revision\"",
                    "resource.label.service_name=\"${each.value}\"",
                  ])
                  aggregation = {
                    alignmentPeriod    = "300s"
                    perSeriesAligner   = "ALIGN_PERCENTILE_95"
                    crossSeriesReducer = "REDUCE_MAX"
                    groupByFields      = ["resource.label.service_name"]
                  }
                }
              }
            }]
          }
        },
        {
          title = "Instances"
          xyChart = {
            dataSets = [{
              plotType   = "STACKED_AREA"
              targetAxis = "Y1"
              timeSeriesQuery = {
                timeSeriesFilter = {
                  filter = join(" AND ", [
                    "metric.type=\"run.googleapis.com/container/instance_count\"",
                    "resource.type=\"cloud_run_revision\"",
                    "resource.label.service_name=\"${each.value}\"",
                  ])
                  aggregation = {
                    alignmentPeriod    = "300s"
                    perSeriesAligner   = "ALIGN_MAX"
                    crossSeriesReducer = "REDUCE_SUM"
                    groupByFields      = ["metric.label.state"]
                  }
                }
              }
            }]
          }
        },
        ] : merge(
        { width = 6, height = 4, widget = widget },
        { for k, v in { xPos = (i % 2) * 6, yPos = floor(i / 2) * 4 } : k => v if v != 0 },
      )]
    }
  })
}
