variable "name" {
  type = string
}

variable "bucket_name" {
  description = "Globally unique bucket name."
  type        = string
}

variable "domain_name" {
  description = "CDN hostname (e.g. cdn.olivia.example.com); empty = *.cloudfront.net."
  type        = string
  default     = ""
}

variable "acm_certificate_arn_us_east_1" {
  description = "ACM cert in us-east-1 covering domain_name (required if domain_name is set)."
  type        = string
  default     = ""
}

variable "route53_zone_id" {
  type    = string
  default = ""
}

variable "cors_allowed_origins" {
  description = "Web origins allowed to PUT presigned uploads."
  type        = list(string)
}

variable "price_class" {
  type    = string
  default = "PriceClass_100"
}

variable "tags" {
  type    = map(string)
  default = {}
}
