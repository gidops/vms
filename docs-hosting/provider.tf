# ---------------------------------------------------------------------------
# Docs hosting stack — the standalone API reference (apps/docs) as a static
# site on S3 + CloudFront at docs.<domain>.
#
# Deliberately SEPARATE from the app stack (terraform/): the reference is
# shared by link with developers/IT and must stay up while the VMS
# environment is torn down for cost. Destroying terraform/ never touches
# this; destroying this never touches the VMS. State lives under its own key
# in the corporate state bucket, like governance/ and jenkins/.
#
# Deploy content with ../deploy-docs.sh after `terraform apply` here.
# ---------------------------------------------------------------------------

terraform {
  required_version = "~> 1.15"

  backend "s3" {
    bucket       = "platta-tfstate-912759111217"
    key          = "docs-hosting/terraform.tfstate"
    region       = "us-east-1"
    profile      = "platta-nonprod"
    use_lockfile = true
    encrypt      = true
  }

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

# CloudFront requires its viewer certificate in us-east-1; this stack is
# us-east-1 anyway, so one provider suffices.
provider "aws" {
  region = var.region
  # Identity Center SSO profile. Run `aws sso login --profile platta-nonprod`
  # when the session expires.
  profile = var.aws_profile
}
