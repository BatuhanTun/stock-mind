terraform {
  required_providers {
    aws = {
      source = "hashicorp/aws"
    }
  }
}

variable "name_prefix" {
  type = string
}

variable "bucket_prefix" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "bootstrap_email" {
  type    = string
  default = null
}

variable "bootstrap_password" {
  type      = string
  default   = null
  sensitive = true
  ephemeral = true
}

variable "lambda_zip" {
  type = string
}

resource "aws_dynamodb_table" "users" {
  name         = "${var.name_prefix}-users"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  on_demand_throughput {
    max_read_request_units  = 10
    max_write_request_units = 5
  }

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }
}

resource "terraform_data" "bootstrap_user" {
  count = var.bootstrap_email == null ? 0 : 1

  triggers_replace = {
    table = aws_dynamodb_table.users.name
    email = var.bootstrap_email
  }

  provisioner "local-exec" {
    working_dir = abspath(path.root)
    command     = "node services/user/seed-user.mjs"
    environment = {
      STOCKMIND_USER_REGION   = var.aws_region
      STOCKMIND_USER_TABLE    = aws_dynamodb_table.users.name
      STOCKMIND_USER_EMAIL    = var.bootstrap_email
      STOCKMIND_USER_PASSWORD = var.bootstrap_password == null ? "" : var.bootstrap_password
    }
  }
}

resource "aws_dynamodb_table" "products" {
  name         = "${var.name_prefix}-products"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  on_demand_throughput {
    max_read_request_units  = 10
    max_write_request_units = 5
  }

  attribute {
    name = "id"
    type = "S"
  }

  attribute {
    name = "catalogPk"
    type = "S"
  }

  global_secondary_index {
    name = "ProductsByCatalog"

    on_demand_throughput {
      max_read_request_units  = 10
      max_write_request_units = 5
    }

    key_schema {
      attribute_name = "catalogPk"
      key_type       = "HASH"
    }

    key_schema {
      attribute_name = "id"
      key_type       = "RANGE"
    }

    projection_type = "ALL"
  }

  point_in_time_recovery {
    enabled = true
  }
}

resource "aws_dynamodb_table" "refresh_sessions" {
  name         = "${var.name_prefix}-refresh-sessions"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  on_demand_throughput {
    max_read_request_units  = 10
    max_write_request_units = 5
  }

  attribute {
    name = "id"
    type = "S"
  }

  ttl {
    attribute_name = "ttl"
    enabled        = true
  }
}

resource "aws_s3_bucket" "product_images" {
  bucket = "${var.bucket_prefix}-images"
}

resource "aws_s3_bucket_public_access_block" "product_images" {
  bucket                  = aws_s3_bucket.product_images.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "product_images" {
  bucket = aws_s3_bucket.product_images.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_secretsmanager_secret" "jwt" {
  name_prefix = "${var.name_prefix}/jwt/signing-"
  description = "Signing key shared by the StockMind API routers."

  lifecycle {
    # Keep existing signing keys when upgrading from the fixed secret name.
    ignore_changes = [name, name_prefix]
  }
}

ephemeral "aws_secretsmanager_random_password" "jwt" {
  password_length     = 64
  exclude_punctuation = true
}

resource "aws_secretsmanager_secret_version" "jwt" {
  secret_id                = aws_secretsmanager_secret.jwt.id
  secret_string_wo         = ephemeral.aws_secretsmanager_random_password.jwt.random_password
  secret_string_wo_version = 1
}

resource "aws_iam_role" "api" {
  name = "${var.name_prefix}-api"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${var.name_prefix}-api"
  retention_in_days = 14
}

resource "aws_iam_role_policy" "api" {
  role = aws_iam_role.api.id
  name = "api"

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.api.arn}:*"
      },
      {
        Effect   = "Allow"
        Action   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Scan"]
        Resource = [aws_dynamodb_table.users.arn, aws_dynamodb_table.refresh_sessions.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem"]
        Resource = aws_dynamodb_table.products.arn
      },
      {
        Effect   = "Allow"
        Action   = "dynamodb:Query"
        Resource = "${aws_dynamodb_table.products.arn}/index/ProductsByCatalog"
      },
      {
        Effect    = "Allow"
        Action    = "s3:ListBucket"
        Resource  = aws_s3_bucket.product_images.arn
        Condition = { StringLike = { "s3:prefix" = "products/*" } }
      },
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = "${aws_s3_bucket.product_images.arn}/products/*"
      },
      {
        Effect   = "Allow"
        Action   = "secretsmanager:GetSecretValue"
        Resource = aws_secretsmanager_secret.jwt.arn
      }
    ]
  })
}

resource "aws_lambda_function" "api" {
  function_name    = "${var.name_prefix}-api"
  role             = aws_iam_role.api.arn
  filename         = var.lambda_zip
  source_code_hash = fileexists(var.lambda_zip) ? filebase64sha256(var.lambda_zip) : null
  handler          = "index.handler"
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  memory_size      = 512
  timeout          = 25

  environment {
    variables = {
      USER_TABLE           = aws_dynamodb_table.users.name
      PRODUCT_TABLE        = aws_dynamodb_table.products.name
      REFRESH_TOKEN_TABLE  = aws_dynamodb_table.refresh_sessions.name
      PRODUCT_IMAGE_BUCKET = aws_s3_bucket.product_images.bucket
      JWT_SECRET_ARN       = aws_secretsmanager_secret.jwt.arn
    }
  }

  lifecycle {
    precondition {
      condition     = fileexists(var.lambda_zip)
      error_message = "The Lambda ZIP is missing. Run npm run build:deploy before planning."
    }
  }

  depends_on = [aws_iam_role_policy.api, aws_secretsmanager_secret_version.jwt]
}

resource "aws_apigatewayv2_api" "api" {
  name          = "${var.name_prefix}-api"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "api" {
  api_id                 = aws_apigatewayv2_api.api.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.api.invoke_arn
  integration_method     = "POST"
  payload_format_version = "2.0"
  timeout_milliseconds   = 29000
}

resource "aws_apigatewayv2_route" "api" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.api.id}"
}

resource "aws_cloudwatch_log_group" "gateway" {
  name              = "/aws/apigateway/${var.name_prefix}-api"
  retention_in_days = 14
}

resource "aws_apigatewayv2_stage" "api" {
  api_id      = aws_apigatewayv2_api.api.id
  name        = "$default"
  auto_deploy = true

  default_route_settings {
    throttling_rate_limit  = 10
    throttling_burst_limit = 20
  }

  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.gateway.arn
    format = jsonencode({
      requestId      = "$context.requestId"
      method         = "$context.httpMethod"
      routeKey       = "$context.routeKey"
      status         = "$context.status"
      responseLength = "$context.responseLength"
    })
  }
}

resource "aws_lambda_permission" "gateway" {
  statement_id  = "AllowStockMindApiGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.api.execution_arn}/*"
}

output "api_endpoint" {
  value = aws_apigatewayv2_api.api.api_endpoint
}

output "users_table_name" {
  value = aws_dynamodb_table.users.name
}

output "products_table_name" {
  value = aws_dynamodb_table.products.name
}
