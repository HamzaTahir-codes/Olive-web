output "primary_identifier" {
  value = aws_db_instance.primary.identifier
}

output "primary_address" {
  value = aws_db_instance.primary.address
}

output "replica_identifier" {
  value = try(aws_db_instance.replica[0].identifier, null)
}

output "replica_address" {
  description = "Read replica endpoint (falls back to the primary when no replica)."
  value       = try(aws_db_instance.replica[0].address, aws_db_instance.primary.address)
}

output "proxy_endpoint" {
  value = aws_db_proxy.this.endpoint
}

output "proxy_name" {
  value = aws_db_proxy.this.name
}

output "db_name" {
  value = var.db_name
}

output "username" {
  value = var.username
}

output "password" {
  value     = random_password.master.result
  sensitive = true
}

output "master_secret_arn" {
  value = aws_secretsmanager_secret.master.arn
}

output "db_security_group_id" {
  value = aws_security_group.db.id
}
