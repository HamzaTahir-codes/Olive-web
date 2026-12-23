locals {
  name         = "olivia-${var.environment}"
  cluster_name = local.name
  app_domain   = var.app_domain
  cdn_domain   = var.cdn_domain

  tags = {
    Project     = "olivia-market"
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

# ------------------------------------------------------------------ network
module "network" {
  source = "../../modules/network"

  name               = local.name
  cluster_name       = local.cluster_name
  cidr               = var.vpc_cidr
  azs                = var.azs
  single_nat_gateway = var.single_nat_gateway
  tags               = local.tags
}

# ------------------------------------------------------------------ compute
module "eks" {
  source = "../../modules/eks"

  cluster_name                 = local.cluster_name
  cluster_version              = var.eks_version
  vpc_id                       = module.network.vpc_id
  private_subnet_ids           = module.network.private_subnet_ids
  endpoint_public_access_cidrs = var.eks_public_access_cidrs

  system_instance_types = var.system_instance_types
  app_instance_types    = var.app_instance_types
  app_min_size          = var.app_min_nodes
  app_max_size          = var.app_max_nodes
  tags                  = local.tags
}

module "ecr" {
  count  = var.create_ecr ? 1 : 0
  source = "../../modules/ecr"
  tags   = local.tags
}

# ------------------------------------------------------------------ data
module "rds" {
  source = "../../modules/rds"

  name                       = local.name
  secret_prefix              = "olivia/${var.environment}"
  vpc_id                     = module.network.vpc_id
  subnet_ids                 = module.network.database_subnet_ids
  db_subnet_group_name       = module.network.database_subnet_group_name
  allowed_security_group_ids = [module.eks.node_security_group_id, module.eks.cluster_primary_security_group_id]

  instance_class         = var.rds_instance_class
  replica_instance_class = var.rds_replica_instance_class
  create_read_replica    = var.rds_create_read_replica
  multi_az               = var.rds_multi_az
  deletion_protection    = var.deletion_protection
  tags                   = local.tags
}

module "redis" {
  source = "../../modules/redis"

  name                       = local.name
  vpc_id                     = module.network.vpc_id
  subnet_group_name          = module.network.elasticache_subnet_group_name
  allowed_security_group_ids = [module.eks.node_security_group_id, module.eks.cluster_primary_security_group_id]

  node_type            = var.redis_node_type
  cluster_mode_enabled = true
  shards               = var.redis_shards
  replicas_per_shard   = var.redis_replicas_per_shard
  tags                 = local.tags
}

# ------------------------------------------------------------------ edge
module "dns" {
  source = "../../modules/dns_acm"
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }

  zone_name  = var.route53_zone_name
  app_domain = local.app_domain
  app_sans   = ["www.${local.app_domain}"]
  cdn_domain = local.cdn_domain
  tags       = local.tags
}

module "media" {
  source = "../../modules/media_cdn"

  name                          = local.name
  bucket_name                   = "${local.name}-media-${data.aws_caller_identity.current.account_id}"
  domain_name                   = local.cdn_domain
  acm_certificate_arn_us_east_1 = module.dns.cdn_certificate_arn
  route53_zone_id               = module.dns.zone_id
  cors_allowed_origins          = ["https://${local.app_domain}", "https://www.${local.app_domain}"]
  price_class                   = var.cloudfront_price_class
  tags                          = local.tags
}

module "waf" {
  source = "../../modules/waf"

  name              = local.name
  global_rate_limit = var.waf_global_rate_limit
  auth_rate_limit   = var.waf_auth_rate_limit
  tags              = local.tags
}

# ------------------------------------------------------------------ secrets & IAM
module "secrets" {
  source = "../../modules/secrets"

  prefix              = "olivia/${var.environment}"
  db_username         = module.rds.username
  db_password         = module.rds.password
  db_name             = module.rds.db_name
  db_proxy_endpoint   = module.rds.proxy_endpoint
  db_primary_endpoint = module.rds.primary_address
  db_read_endpoint    = module.rds.replica_address
  redis_url           = module.redis.url
  prisma_pool_size    = var.prisma_pool_size
  tags                = local.tags
}

module "irsa" {
  source = "../../modules/irsa"

  name              = local.name
  cluster_name      = module.eks.cluster_name
  oidc_provider_arn = module.eks.oidc_provider_arn
  route53_zone_arn  = module.dns.zone_arn
  app_secret_arns   = module.secrets.secret_arns
  media_policy_arn  = module.media.app_policy_arn
  tags              = local.tags
}

# ------------------------------------------------------------------ alarms
module "alarms" {
  source = "../../modules/alarms"

  name                          = local.name
  alarm_emails                  = var.alarm_emails
  rds_primary_identifier        = module.rds.primary_identifier
  rds_replica_identifier        = module.rds.replica_identifier
  rds_proxy_name                = module.rds.proxy_name
  rds_max_connections_threshold = var.rds_connections_alarm_threshold
  redis_node_ids                = module.redis.member_node_ids
  alb_arn_suffix                = var.alb_arn_suffix
  tags                          = local.tags
}

data "aws_caller_identity" "current" {}
