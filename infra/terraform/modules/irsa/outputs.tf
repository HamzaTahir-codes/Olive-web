output "lb_controller_role_arn" {
  value = module.lb_controller.iam_role_arn
}

output "cluster_autoscaler_role_arn" {
  value = module.cluster_autoscaler.iam_role_arn
}

output "external_dns_role_arn" {
  value = module.external_dns.iam_role_arn
}

output "external_secrets_role_arn" {
  value = module.external_secrets.iam_role_arn
}

output "app_role_arn" {
  value = module.app.iam_role_arn
}
