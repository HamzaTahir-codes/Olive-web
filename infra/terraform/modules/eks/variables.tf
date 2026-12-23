variable "cluster_name" {
  type = string
}

variable "cluster_version" {
  description = "Kubernetes minor version."
  type        = string
  default     = "1.33"
}

variable "vpc_id" {
  type = string
}

variable "private_subnet_ids" {
  type = list(string)
}

variable "endpoint_public_access" {
  description = "Expose the API server publicly (restricted by CIDR)."
  type        = bool
  default     = true
}

variable "endpoint_public_access_cidrs" {
  description = "CIDRs allowed to reach the public API endpoint (office/VPN/CI)."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "system_instance_types" {
  type    = list(string)
  default = ["m7i.large"]
}

variable "system_min_size" {
  type    = number
  default = 2
}

variable "system_max_size" {
  type    = number
  default = 4
}

variable "app_instance_types" {
  description = "Multiple types improve Spot/On-Demand availability."
  type        = list(string)
  default     = ["c7i.2xlarge", "c6i.2xlarge"]
}

variable "app_capacity_type" {
  type    = string
  default = "ON_DEMAND"
}

variable "app_min_size" {
  type    = number
  default = 3
}

variable "app_max_size" {
  type    = number
  default = 20
}

variable "tags" {
  type    = map(string)
  default = {}
}
