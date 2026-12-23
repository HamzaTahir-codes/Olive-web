variable "prefix" {
  type    = string
  default = "olivia"
}

variable "repositories" {
  type    = list(string)
  default = ["api", "web"]
}

variable "keep_images" {
  type    = number
  default = 100
}

variable "tags" {
  type    = map(string)
  default = {}
}
