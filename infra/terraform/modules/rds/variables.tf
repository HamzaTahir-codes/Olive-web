variable "name" {
  type = string
}

variable "secret_prefix" {
  description = "Secrets Manager path prefix, e.g. olivia/production."
  type        = string
}

variable "vpc_id" {
  type = string
}

variable "subnet_ids" {
  description = "Subnets for RDS Proxy (database or private subnets)."
  type        = list(string)
}

variable "db_subnet_group_name" {
  type = string
}

variable "allowed_security_group_ids" {
  description = "Security groups (EKS nodes/pods) allowed to connect."
  type        = list(string)
}

variable "engine_version" {
  type    = string
  default = "16"
}

variable "instance_class" {
  type    = string
  default = "db.r7g.xlarge"
}

variable "replica_instance_class" {
  type    = string
  default = "db.r7g.large"
}

variable "create_read_replica" {
  type    = bool
  default = true
}

variable "multi_az" {
  type    = bool
  default = true
}

variable "db_name" {
  type    = string
  default = "olivia"
}

variable "username" {
  type    = string
  default = "olivia"
}

variable "allocated_storage" {
  type    = number
  default = 100
}

variable "max_allocated_storage" {
  description = "Storage autoscaling ceiling (GiB)."
  type        = number
  default     = 1000
}

variable "backup_retention_days" {
  type    = number
  default = 14
}

variable "deletion_protection" {
  type    = bool
  default = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
