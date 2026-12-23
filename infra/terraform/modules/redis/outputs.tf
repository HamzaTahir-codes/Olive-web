output "replication_group_id" {
  value = aws_elasticache_replication_group.this.id
}

output "endpoint" {
  description = "Configuration endpoint (cluster mode) or primary endpoint."
  value = (var.cluster_mode_enabled
    ? aws_elasticache_replication_group.this.configuration_endpoint_address
  : aws_elasticache_replication_group.this.primary_endpoint_address)
}

output "auth_token" {
  value     = random_password.auth.result
  sensitive = true
}

output "url" {
  description = "rediss:// URL for REDIS_URL."
  value = format("rediss://:%s@%s:6379", random_password.auth.result,
    var.cluster_mode_enabled
    ? aws_elasticache_replication_group.this.configuration_endpoint_address
  : aws_elasticache_replication_group.this.primary_endpoint_address)
  sensitive = true
}

# Deterministic node IDs for per-node CloudWatch alarms.
output "member_node_ids" {
  value = (var.cluster_mode_enabled
    ? flatten([for s in range(1, var.shards + 1) : [for n in range(1, var.replicas_per_shard + 2) : format("%s-%04d-%03d", var.name, s, n)]])
  : [for n in range(1, var.replicas_per_shard + 2) : format("%s-%03d", var.name, n)])
}
