output "zone_id" {
  value = data.aws_route53_zone.this.zone_id
}

output "zone_arn" {
  value = data.aws_route53_zone.this.arn
}

output "app_certificate_arn" {
  description = "Use in alb.ingress.kubernetes.io/certificate-arn."
  value       = aws_acm_certificate_validation.app.certificate_arn
}

output "cdn_certificate_arn" {
  value = aws_acm_certificate_validation.cdn.certificate_arn
}
