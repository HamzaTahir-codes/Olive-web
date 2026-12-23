# Application secrets in AWS Secrets Manager, synced into the cluster by
# External Secrets Operator as the K8s Secret `olivia-secrets`.
#
#   <prefix>/app     — Terraform-owned: connection strings + JWT secrets
#   <prefix>/stripe  — Human-owned: Stripe keys (Terraform creates a placeholder
#                      once and then ignores the value)
#
# NOTE: generated values live in Terraform state — the state bucket is
# encrypted, versioned and access-restricted (see environments/*/backend.tf).

resource "random_password" "jwt_access" {
  length  = 64
  special = false
}

resource "random_password" "jwt_refresh" {
  length  = 64
  special = false
}

locals {
  pg_auth = "${var.db_username}:${var.db_password}"
  # Writer traffic goes through RDS Proxy; pgbouncer=true disables named
  # prepared statements in Prisma (reduces proxy session pinning).
  database_url      = "postgresql://${local.pg_auth}@${var.db_proxy_endpoint}:5432/${var.db_name}?sslmode=require&pgbouncer=true&connection_limit=${var.prisma_pool_size}&pool_timeout=20"
  database_read_url = "postgresql://${local.pg_auth}@${var.db_read_endpoint}:5432/${var.db_name}?sslmode=require&connection_limit=${var.prisma_pool_size}&pool_timeout=20"
  direct_url        = "postgresql://${local.pg_auth}@${var.db_primary_endpoint}:5432/${var.db_name}?sslmode=require"
}

resource "aws_secretsmanager_secret" "app" {
  name                    = "${var.prefix}/app"
  description             = "Olivia Market application secrets (Terraform-managed)"
  recovery_window_in_days = 7
  tags                    = var.tags
}

resource "aws_secretsmanager_secret_version" "app" {
  secret_id = aws_secretsmanager_secret.app.id
  secret_string = jsonencode({
    DATABASE_URL       = local.database_url
    DATABASE_READ_URL  = local.database_read_url
    DIRECT_URL         = local.direct_url
    REDIS_URL          = var.redis_url
    JWT_ACCESS_SECRET  = random_password.jwt_access.result
    JWT_REFRESH_SECRET = random_password.jwt_refresh.result
    S3_ACCESS_KEY      = "" # IRSA — SDK default credential chain
    S3_SECRET_KEY      = ""
  })
}

resource "aws_secretsmanager_secret" "stripe" {
  name                    = "${var.prefix}/stripe"
  description             = "Stripe keys — set manually (aws secretsmanager put-secret-value)"
  recovery_window_in_days = 7
  tags                    = var.tags
}

resource "aws_secretsmanager_secret_version" "stripe" {
  secret_id = aws_secretsmanager_secret.stripe.id
  secret_string = jsonencode({
    STRIPE_SECRET_KEY     = ""
    STRIPE_WEBHOOK_SECRET = ""
    SMTP_USER             = ""
    SMTP_PASSWORD         = ""
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}
