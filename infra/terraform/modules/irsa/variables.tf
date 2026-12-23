variable "name" {
  description = "Name prefix, e.g. olivia-production."
  type        = string
}

variable "cluster_name" {
  type = string
}

variable "oidc_provider_arn" {
  type = string
}

variable "route53_zone_arn" {
  type = string
}

variable "app_namespace" {
  type    = string
  default = "olivia"
}

variable "app_secret_arns" {
  description = "Secrets Manager ARNs the External Secrets role may read."
  type        = list(string)
}

variable "media_policy_arn" {
  description = "IAM policy granting the app access to the media bucket."
  type        = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
