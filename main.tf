terraform {
  required_version = ">= 1.11, < 2.0"

  backend "s3" {
    region       = "eu-west-1"
    encrypt      = true
    use_lockfile = true
  }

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

  validation {
    condition     = (var.bootstrap_email != null && var.bootstrap_email != "") == (var.bootstrap_password != null && var.bootstrap_password != "")
    error_message = "Set both bootstrap email and password or leave both empty."
  }
}

variable "budget_alert_email" {
  type        = string
  description = "Email address receiving AWS monthly budget notifications."
  nullable    = false

  validation {
    condition     = can(regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", var.budget_alert_email))
    error_message = "Set a valid billing notification email address."
  }
}

resource "aws_budgets_budget" "monthly" {
  name         = "${local.name_prefix}-monthly-cost"
  account_id   = data.aws_caller_identity.current.account_id
  budget_type  = "COST"
  limit_amount = "5"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.budget_alert_email]
  }
}

module "services" {
  source = "./services"

  name_prefix        = local.name_prefix
  bucket_prefix      = local.bucket_prefix
  aws_region         = local.aws_region
  lambda_zip         = abspath("${path.module}/.artifacts/api.zip")
  bootstrap_email    = var.bootstrap_email == "" ? null : var.bootstrap_email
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
