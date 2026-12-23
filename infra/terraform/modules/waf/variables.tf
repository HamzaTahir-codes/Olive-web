variable "name" {
  type = string
}

variable "global_rate_limit" {
  description = "Max requests per IP per 5 minutes (all paths)."
  type        = number
  default     = 3000
}

variable "auth_rate_limit" {
  description = "Max requests per IP per 5 minutes to /api/v1/auth/*."
  type        = number
  default     = 100
}

variable "tags" {
  type    = map(string)
  default = {}
}
