terraform {
  required_version = ">= 1.11, < 2.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.42.0"
    }
  }
}

provider "aws" {
  region = local.aws_region

  default_tags {
    tags = {
      Project     = "stock-mind"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

data "aws_caller_identity" "current" {}

locals {
  aws_region    = "eu-west-1"
  name_prefix   = "stock-mind-${var.environment}"
  bucket_prefix = "${local.name_prefix}-${data.aws_caller_identity.current.account_id}-${local.aws_region}"
}

variable "environment" {
  type        = string
  description = "Environment identifier used in AWS resource names."
  default     = "dev"

  validation {
    condition     = can(regex("^[a-z0-9]([a-z0-9-]{0,14}[a-z0-9])?$", var.environment))
    error_message = "Use up to 16 lowercase letters, numbers or hyphens, with no leading or trailing hyphen."
  }
}

variable "bootstrap_email" {
  type        = string
  description = "Email for the optional initial user."
  default     = null
}

variable "bootstrap_password" {
  type        = string
  description = "Password for the optional initial user."
  default     = null
  sensitive   = true
  ephemeral   = true
}

module "services" {
  source = "./services"

  name_prefix        = local.name_prefix
  bucket_prefix      = local.bucket_prefix
  aws_region         = local.aws_region
  lambda_zip         = abspath("${path.module}/.artifacts/api.zip")
  bootstrap_email    = var.bootstrap_email
  bootstrap_password = var.bootstrap_password
}

module "web" {
  source = "./web"

  name_prefix   = local.name_prefix
  bucket_prefix = local.bucket_prefix
  api_endpoint  = module.services.api_endpoint
  web_dist      = abspath("${path.module}/.artifacts/web")
}

output "web_url" {
  value       = module.web.url
  description = "Public frontend URL on the CloudFront domain."
}

output "api_url" {
  value       = "${module.web.url}/api"
  description = "Public API base URL through CloudFront."
}

output "api_gateway_url" {
  value       = "${module.services.api_endpoint}/api"
  description = "API Gateway origin URL."
}

output "users_table_name" {
  value = module.services.users_table_name
}

output "products_table_name" {
  value = module.services.products_table_name
}
