variable "zone_name" {
  description = "Existing public Route53 hosted zone, e.g. olivia.example.com."
  type        = string
}

variable "app_domain" {
  description = "Storefront hostname served by the ALB."
  type        = string
}

variable "app_sans" {
  description = "Additional names on the ALB certificate."
  type        = list(string)
  default     = []
}

variable "cdn_domain" {
  description = "Media CDN hostname (CloudFront)."
  type        = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
