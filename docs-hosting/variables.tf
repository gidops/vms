variable "region" {
  description = "AWS region. Keep us-east-1: CloudFront viewer certificates must live there."
  type        = string
  default     = "us-east-1"
}

variable "aws_profile" {
  description = "AWS CLI profile (Identity Center SSO) for the Platta non-prod account."
  type        = string
  default     = "platta-nonprod"
}

# Same apex as the VMS stack; its hosted zone lives OUTSIDE both stacks (see
# terraform/acm.tf for why). Only the zone is shared — no resource here
# depends on the VMS stack's state.
variable "domain_name" {
  description = "Apex domain whose hosted zone holds the docs record."
  type        = string
  default     = "aatcvms.online"
}

variable "subdomain" {
  description = "Host label for the reference (docs.<domain_name>)."
  type        = string
  default     = "docs"
}
