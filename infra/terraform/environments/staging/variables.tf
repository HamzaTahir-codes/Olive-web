variable "environment" {
  type    = string
  default = "staging"
}

variable "region" {
  type    = string
  default = "us-east-1"
}

variable "azs" {
  type    = list(string)
  default = ["us-east-1a", "us-east-1b", "us-east-1c"]
}

variable "vpc_cidr" {
  type    = string
  default = "10.1.0.0/16"
}

variable "single_nat_gateway" {
  description = "Staging: one shared NAT to save cost."
  type        = bool
  default     = true
}

# ---------------------------------------------------------------- DNS
variable "route53_zone_name" {
  description = "Existing public hosted zone."
  type        = string
  default     = "olivia.example.com"
}

variable "app_domain" {
  type    = string
  default = "staging.olivia.example.com"
}

variable "cdn_domain" {
  type    = string
  default = "cdn.staging.olivia.example.com"
}

# ---------------------------------------------------------------- EKS
variable "eks_version" {
  type    = string
  default = "1.33"
}

variable "eks_public_access_cidrs" {
  description = "Restrict to VPN/CI egress IPs."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "system_instance_types" {
  type    = list(string)
  default = ["m7i.large", "m6i.large"]
}

variable "app_instance_types" {
  type    = list(string)
  default = ["c7i.xlarge", "c6i.xlarge"]
}

variable "app_min_nodes" {
  type    = number
  default = 2
}

variable "app_max_nodes" {
  type    = number
  default = 6
}

variable "create_ecr" {
  description = "Create the shared ECR repos in this environment (only one env should)."
  type        = bool
  default     = false
}

# ---------------------------------------------------------------- RDS
variable "rds_instance_class" {
  type    = string
  default = "db.t4g.medium"
}

variable "rds_replica_instance_class" {
  type    = string
  default = "db.r7g.large"
}

variable "rds_create_read_replica" {
  type    = bool
  default = false
}

variable "rds_multi_az" {
  type    = bool
  default = false
}

variable "rds_connections_alarm_threshold" {
  description = "~80% of max_connections for the instance class (r7g.xlarge ~ 3400)."
  type        = number
  default     = 300
}

variable "prisma_pool_size" {
  description = "Prisma connection_limit per api/worker pod."
  type        = number
  default     = 10
}

variable "deletion_protection" {
  type    = bool
  default = false
}

# ---------------------------------------------------------------- Redis
variable "redis_node_type" {
  type    = string
  default = "cache.t4g.medium"
}

variable "redis_shards" {
  type    = number
  default = 1
}

variable "redis_replicas_per_shard" {
  type    = number
  default = 1
}

# ---------------------------------------------------------------- Edge
variable "cloudfront_price_class" {
  type    = string
  default = "PriceClass_100"
}

variable "waf_global_rate_limit" {
  description = "Requests per IP per 5 min."
  type        = number
  default     = 6000
}

variable "waf_auth_rate_limit" {
  description = "Requests per IP per 5 min on /api/v1/auth/."
  type        = number
  default     = 100
}

variable "alb_arn_suffix" {
  description = "Set after first deploy (ALB created by the LB controller) to enable ALB alarms."
  type        = string
  default     = ""
}

variable "alarm_emails" {
  type    = list(string)
  default = []
}
