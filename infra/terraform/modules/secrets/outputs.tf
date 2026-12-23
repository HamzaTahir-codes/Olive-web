output "app_secret_arn" {
  value = aws_secretsmanager_secret.app.arn
}

output "stripe_secret_arn" {
  value = aws_secretsmanager_secret.stripe.arn
}

output "secret_arns" {
  value = [aws_secretsmanager_secret.app.arn, aws_secretsmanager_secret.stripe.arn]
}

output "app_secret_name" {
  value = aws_secretsmanager_secret.app.name
}

output "stripe_secret_name" {
  value = aws_secretsmanager_secret.stripe.name
}
