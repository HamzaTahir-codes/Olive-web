variable "name" {
  type = string
}

variable "alarm_emails" {
  description = "Email addresses subscribed to the alarm topic (confirm via email)."
  type        = list(string)
  default     = []
}

variable "rds_primary_identifier" {
  type = string
}

variable "rds_replica_identifier" {
  type    = string
  default = null
}

variable "rds_proxy_name" {
  type = string
}

variable "rds_max_connections_threshold" {
  description = "Alarm when DatabaseConnections exceeds this (set ~80% of max_connections)."
  type        = number
  default     = 1200
}

variable "rds_pinned_threshold" {
  type    = number
  default = 200
}

variable "redis_node_ids" {
  type = list(string)
}

variable "alb_arn_suffix" {
  type    = string
  default = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
