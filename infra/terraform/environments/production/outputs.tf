output "region" {
  value = var.region
}

output "vpc_id" {
  value = module.network.vpc_id
}

output "eks_cluster_name" {
  description = "aws eks update-kubeconfig --name <this> --region <region>"
  value       = module.eks.cluster_name
}

output "eks_cluster_endpoint" {
  value = module.eks.cluster_endpoint
}

output "ecr_repository_urls" {
  value = try(module.ecr[0].repository_urls, {})
}

output "rds_primary_endpoint" {
  value = module.rds.primary_address
}

output "rds_replica_endpoint" {
  value = module.rds.replica_address
}

output "rds_proxy_endpoint" {
  value = module.rds.proxy_endpoint
}

output "redis_endpoint" {
  value = module.redis.endpoint
}

output "media_bucket" {
  value = module.media.bucket_name
}

output "media_public_url" {
  description = "S3_PUBLIC_URL"
  value       = module.media.public_url
}

output "cloudfront_distribution_id" {
  value = module.media.cloudfront_distribution_id
}

output "acm_certificate_arn" {
  description = "alb.ingress.kubernetes.io/certificate-arn"
  value       = module.dns.app_certificate_arn
}

output "waf_web_acl_arn" {
  description = "alb.ingress.kubernetes.io/wafv2-acl-arn"
  value       = module.waf.web_acl_arn
}

output "app_secret_name" {
  value = module.secrets.app_secret_name
}

output "stripe_secret_name" {
  value = module.secrets.stripe_secret_name
}

output "irsa_role_arns" {
  value = {
    aws_load_balancer_controller = module.irsa.lb_controller_role_arn
    cluster_autoscaler           = module.irsa.cluster_autoscaler_role_arn
    external_dns                 = module.irsa.external_dns_role_arn
    external_secrets             = module.irsa.external_secrets_role_arn
    app                          = module.irsa.app_role_arn
  }
}

output "alarms_sns_topic_arn" {
  value = module.alarms.sns_topic_arn
}
