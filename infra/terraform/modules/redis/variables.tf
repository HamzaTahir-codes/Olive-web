variable "name" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "subnet_group_name" {
  type = string
}

variable "allowed_security_group_ids" {
  type = list(string)
}

variable "engine_version" {
  type    = string
  default = "7.1"
}

variable "node_type" {
  type    = string
  default = "cache.r7g.large"
}

variable "cluster_mode_enabled" {
  type    = bool
  default = true
}

variable "shards" {
  description = "Node groups (shards) when cluster mode is enabled."
  type        = number
  default     = 2
}

variable "replicas_per_shard" {
  description = "Replicas per shard (>=1 for Multi-AZ failover)."
  type        = number
  default     = 1
}

variable "snapshot_retention_days" {
  type    = number
  default = 7
}

variable "tags" {
  type    = map(string)
  default = {}
}
