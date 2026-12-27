#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

region=eu-west-1
environment=${TF_VAR_environment:-dev}
if [[ ! "$environment" =~ ^[a-z0-9]([a-z0-9-]{0,14}[a-z0-9])?$ ]]; then
  echo "Invalid deployment environment: $environment" >&2
  exit 1
fi

account_id=$(aws sts get-caller-identity --query Account --output text)
bucket="stock-mind-${account_id}-${region}-tfstate"

if ! result=$(aws s3api head-bucket --bucket "$bucket" --expected-bucket-owner "$account_id" --region "$region" 2>&1); then
  if [[ "$result" != *"(404)"* ]]; then
    echo "$result" >&2
    exit 1
  fi

  aws s3api create-bucket --bucket "$bucket" --region "$region" \
    --create-bucket-configuration "LocationConstraint=$region"
fi

aws s3api put-public-access-block --bucket "$bucket" --expected-bucket-owner "$account_id" --region "$region" \
  --public-access-block-configuration 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true'
aws s3api put-bucket-versioning --bucket "$bucket" --expected-bucket-owner "$account_id" --region "$region" \
  --versioning-configuration Status=Enabled

terraform init \
  -backend-config="bucket=$bucket" \
  -backend-config="key=$environment/terraform.tfstate" \
  "$@"
