variable "prefix" {
  description = "Secrets Manager path prefix, e.g. olivia/production."
  type        = string
}

variable "db_username" {
  type = string
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "db_name" {
  type = string
}

variable "db_proxy_endpoint" {
  type = string
}

variable "db_primary_endpoint" {
  type = string
}

variable "db_read_endpoint" {
  type = string
}

variable "redis_url" {
  type      = string
  sensitive = true
}

variable "prisma_pool_size" {
  description = "Prisma connection_limit per pod."
  type        = number
  default     = 10
}

variable "tags" {
  type    = map(string)
  default = {}
}
