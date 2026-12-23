# Remote state: S3 (versioned, encrypted, private) + DynamoDB lock table.
# Bootstrap once per AWS account (outside this config), e.g.:
#   aws s3api create-bucket --bucket olivia-terraform-state-123456789012 --region us-east-1
#   aws s3api put-bucket-versioning --bucket olivia-terraform-state-123456789012 \
#       --versioning-configuration Status=Enabled
#   aws s3api put-bucket-encryption --bucket olivia-terraform-state-123456789012 \
#       --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"aws:kms"}}]}'
#   aws s3api put-public-access-block --bucket olivia-terraform-state-123456789012 \
#       --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
#   aws dynamodb create-table --table-name olivia-terraform-locks \
#       --attribute-definitions AttributeName=LockID,AttributeType=S \
#       --key-schema AttributeName=LockID,KeyType=HASH --billing-mode PAY_PER_REQUEST
#
# (Terraform >= 1.10 can use `use_lockfile = true` instead of DynamoDB.)
terraform {
  backend "s3" {
    bucket         = "olivia-terraform-state-123456789012"
    key            = "olivia/production/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "olivia-terraform-locks"
    encrypt        = true
  }
}
