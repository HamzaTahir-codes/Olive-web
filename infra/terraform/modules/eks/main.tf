# EKS with managed node groups.
#
# Node autoscaling: EKS managed node groups tag their ASGs for cluster-autoscaler
# auto-discovery automatically; install cluster-autoscaler with the IRSA role from
# the `irsa` module. Karpenter is the recommended alternative for faster,
# bin-packed scale-out (subnets/SGs are already tagged `karpenter.sh/discovery`);
# if you adopt it, add the `terraform-aws-modules/eks/aws//modules/karpenter`
# submodule and shrink the `app` node group to a small static floor.
module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "~> 20.31"

  cluster_name    = var.cluster_name
  cluster_version = var.cluster_version

  vpc_id                   = var.vpc_id
  subnet_ids               = var.private_subnet_ids
  control_plane_subnet_ids = var.private_subnet_ids

  cluster_endpoint_public_access       = var.endpoint_public_access
  cluster_endpoint_public_access_cidrs = var.endpoint_public_access_cidrs
  cluster_endpoint_private_access      = true

  enable_irsa                              = true
  enable_cluster_creator_admin_permissions = true
  authentication_mode                      = "API_AND_CONFIG_MAP"

  cluster_enabled_log_types = ["api", "audit", "authenticator"]

  cluster_addons = {
    coredns                = { most_recent = true }
    kube-proxy             = { most_recent = true }
    eks-pod-identity-agent = { most_recent = true }
    vpc-cni = {
      most_recent    = true
      before_compute = true
      configuration_values = jsonencode({
        env = {
          ENABLE_PREFIX_DELEGATION = "true" # more pods per node
          WARM_PREFIX_TARGET       = "1"
        }
        # Required for Kubernetes NetworkPolicy enforcement by the VPC CNI.
        enableNetworkPolicy = "true"
      })
    }
  }

  eks_managed_node_group_defaults = {
    ami_type = "AL2023_x86_64_STANDARD"
    block_device_mappings = {
      xvda = {
        device_name = "/dev/xvda"
        ebs = {
          volume_size = 50
          volume_type = "gp3"
          encrypted   = true
        }
      }
    }
    metadata_options = {
      http_endpoint               = "enabled"
      http_tokens                 = "required" # IMDSv2 only
      http_put_response_hop_limit = 1          # pods cannot reach node IMDS
    }
  }

  eks_managed_node_groups = {
    # Cluster add-ons: ingress controller, metrics-server, autoscaler, ESO, monitoring.
    system = {
      instance_types = var.system_instance_types
      min_size       = var.system_min_size
      max_size       = var.system_max_size
      desired_size   = var.system_min_size
      labels         = { "olivia.io/pool" = "system" }
      update_config  = { max_unavailable_percentage = 33 }
    }

    # Application workloads (api, web, worker).
    app = {
      instance_types = var.app_instance_types
      capacity_type  = var.app_capacity_type
      min_size       = var.app_min_size
      max_size       = var.app_max_size
      desired_size   = var.app_min_size
      labels         = { "olivia.io/pool" = "app" }
      update_config  = { max_unavailable_percentage = 33 }
    }
  }

  node_security_group_tags = {
    "karpenter.sh/discovery" = var.cluster_name
  }

  tags = var.tags
}
