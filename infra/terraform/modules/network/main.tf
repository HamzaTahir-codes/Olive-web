# 3-AZ VPC: public (ALB, NAT), private (EKS nodes/pods), database, elasticache subnets.
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.16"

  name = var.name
  cidr = var.cidr
  azs  = var.azs

  # /20 private subnets give plenty of IPs for VPC-CNI pod networking.
  private_subnets     = [for i, _ in var.azs : cidrsubnet(var.cidr, 4, i)]
  public_subnets      = [for i, _ in var.azs : cidrsubnet(var.cidr, 8, 48 + i)]
  database_subnets    = [for i, _ in var.azs : cidrsubnet(var.cidr, 8, 64 + i)]
  elasticache_subnets = [for i, _ in var.azs : cidrsubnet(var.cidr, 8, 80 + i)]

  create_database_subnet_group    = true
  create_elasticache_subnet_group = true

  enable_nat_gateway     = true
  single_nat_gateway     = var.single_nat_gateway
  one_nat_gateway_per_az = !var.single_nat_gateway

  enable_dns_hostnames = true
  enable_dns_support   = true

  # VPC flow logs to CloudWatch (security forensics)
  enable_flow_log                                 = var.enable_flow_logs
  create_flow_log_cloudwatch_log_group            = var.enable_flow_logs
  create_flow_log_cloudwatch_iam_role             = var.enable_flow_logs
  flow_log_cloudwatch_log_group_retention_in_days = 30
  flow_log_max_aggregation_interval               = 60

  public_subnet_tags = {
    "kubernetes.io/role/elb"                    = 1
    "kubernetes.io/cluster/${var.cluster_name}" = "shared"
  }
  private_subnet_tags = {
    "kubernetes.io/role/internal-elb"           = 1
    "kubernetes.io/cluster/${var.cluster_name}" = "shared"
    "karpenter.sh/discovery"                    = var.cluster_name
  }

  tags = var.tags
}

# Gateway endpoint: S3 traffic from pods skips the NAT (cost + latency).
resource "aws_vpc_endpoint" "s3" {
  vpc_id            = module.vpc.vpc_id
  service_name      = "com.amazonaws.${data.aws_region.current.name}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = module.vpc.private_route_table_ids
  tags              = merge(var.tags, { Name = "${var.name}-s3" })
}

data "aws_region" "current" {}
