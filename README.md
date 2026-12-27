The Warehouse Management System (WMS) is an application designed to simplify product stock tracking, internal warehouse operations, inbound–outbound transactions, and inventory management.
With its modern user interface and powerful API infrastructure, it provides businesses with a fast, reliable, and scalable solution.

## Authentication

Set `JWT_SECRET` to a strong secret before starting either service. Access tokens expire in one hour.

Only `POST /auth/login` is public. `POST /auth/refresh` is authenticated with a refresh token. Every other user and product endpoint, including `POST /users`, requires a valid JWT. The first user must therefore be provisioned directly in the `Users` table or through a deployment seed process.

Authenticate with:

```http
POST /auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "your-password"
}
```

Send the returned token to protected user and product endpoints:

```http
Authorization: Bearer <accessToken>
```

Access tokens expire after one hour. Refresh tokens expire after 30 days and are rotated on every use:

```http
POST /auth/refresh
Content-Type: application/json

{
  "refreshToken": "<refreshToken>"
}
```

Refresh sessions are stored in the DynamoDB table configured by `REFRESH_TOKEN_TABLE` (default: `RefreshSessions`). The table uses `id` as its partition key. Each record contains a numeric `ttl` attribute set to 35 days after creation. DynamoDB TTL must be enabled for this attribute when the Terraform infrastructure is added. The application still enforces the 30-day expiry independently of DynamoDB's asynchronous cleanup.

Changing a password or deleting a user revokes all of that user's refresh sessions. Existing access tokens remain valid until their one-hour expiry.

## Web application

The React web application lives in `web/` and uses Ant Design. Run the user service on port `3000`, then start the web app with:

```bash
npm run dev:web
```

Open `http://localhost:5173`. Vite proxies `/api` requests to the local user service.

For local development, the user service runs on port `3000` and the product service runs on port `3001`; Vite proxies product requests to the latter.

## AWS deployment

The root [main.tf](main.tf) configures AWS in `eu-west-1` and connects the [services](services/main.tf) and [web](web/main.tf) modules. An HTTP API Gateway routes requests to one Node.js Lambda for both services. CloudFront serves the React build from a private S3 bucket and proxies `/api/*` to API Gateway on the same hostname.

### GitHub Actions

The [Deploy workflow](.github/workflows/deploy.yml) is triggered manually from **Actions → Deploy → Run workflow**. Select the branch and enter the environment name (default `dev`). The workflow builds the API and web artifacts, assumes an AWS IAM role using GitHub OIDC, initializes Terraform, and applies the saved plan.

Configure the following secrets in the repository or in the matching GitHub environment:

| Secret | Purpose |
| --- | --- |
| `AWS_ROLE_ARN` | Required IAM role ARN for deployment |
| `BUDGET_ALERT_EMAIL` | Required email address for AWS budget notifications |
| `BOOTSTRAP_EMAIL` | Optional initial user email |
| `BOOTSTRAP_PASSWORD` | Optional initial user password (required if email is set) |

The IAM role must trust GitHub's OIDC provider for the repository and target environment (`repo:OWNER/REPOSITORY:environment:ENVIRONMENT`) and have permissions to manage the Terraform resources, AWS Budgets, state bucket and lock objects.

The initialization script checks for `stock-mind-ACCOUNT_ID-eu-west-1-tfstate` and creates it if missing. It enables versioning and blocks public access. Terraform stores state at `ENVIRONMENT/terraform.tfstate` and uses S3 lock files to prevent concurrent state updates.

### Cost protection

Terraform creates a monthly USD 5 AWS cost budget covering the entire target account. It emails the configured address when actual costs exceed USD 4 or USD 5, and when forecasted monthly costs exceed USD 5 once forecasting data is available. Each deployed environment creates its own account-wide budget, so deploying multiple environments into the same account may generate duplicate alerts.

API Gateway throttles requests at a sustained target of 10 requests per second with a burst of 20. Each DynamoDB table and the product catalog index targets a maximum of 10 read and 5 write request units per second. Higher traffic may receive throttling errors. These settings reduce excessive usage, but AWS throttling is best-effort, and charges can continue even when requests are throttled. AWS Budgets uses delayed billing information, so the USD 5 budget does not guarantee a hard spending cap. See [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html).

### Local deployment

From the repository root, use Node.js 24, Bash, and `zip` to prepare the deployment artifacts:

```sh
npm ci
npm run build:deploy
```

Then use Terraform 1.11 or later with AWS credentials for the target account:

```sh
export TF_VAR_budget_alert_email=your-email@example.com
npm run deploy:validate
npm run deploy:plan
terraform apply deploy.tfplan
terraform output -raw web_url
```

The `deploy:validate` script prepares the same S3 backend used by GitHub Actions, initializes Terraform and validates the configuration. The `deploy:plan` script runs the same validation before creating `deploy.tfplan`. Review the plan before applying it.

If you use a named AWS CLI profile, set `AWS_PROFILE` to the target profile before planning and applying. For an IAM Identity Center profile, sign in with `aws sso login --profile <profile>` first.

The build produces `.artifacts/api.zip` and `.artifacts/web/`. Keep both for the plan and apply. Terraform uploads the Lambda package and publishes the web files as S3 objects. Rebuild the artifacts before planning a code update. The default environment is `dev`. Set `TF_VAR_environment=prod` (for example, with `export TF_VAR_environment=prod`) before initializing, planning and applying to another environment. This selects both the state key and resource names. When switching between existing remote environments in the same checkout, run `bash scripts/init-deploy.sh -reconfigure -input=false` after setting the environment.

If the stack was previously deployed using local Terraform state, migrate that state before the first GitHub deployment. From the original checkout with the local state and the correct AWS account and `TF_VAR_environment`, run `bash scripts/init-deploy.sh -migrate-state` and confirm the migration. Verify the existing resources with `terraform state list` before deploying through GitHub Actions.

To create the first login as part of `terraform apply`, set the initial email and enter the password at the hidden prompt before planning and applying:

```sh
export TF_VAR_bootstrap_email=admin@example.com
printf 'Initial password: '
IFS= read -r -s TF_VAR_bootstrap_password
printf '\n'
export TF_VAR_bootstrap_password
npm run deploy:plan
terraform apply deploy.tfplan
unset TF_VAR_bootstrap_email TF_VAR_bootstrap_password
```

The bootstrap writes a password hash to DynamoDB and preserves an existing initial user on retries. The password stays out of Terraform state. Use the CloudFront URL from the `web_url` output. Terraform generates the JWT signing key in Secrets Manager and gives the Lambda access to read it.

## Product catalog

The product table uses the string attribute `id` as its primary key. Product listing queries the `ProductsByCatalog` global secondary index in descending `id` order. The index needs string partition key `catalogPk`, string sort key `id`, and projection `ALL`. Every product uses `PRODUCTS` as its `catalogPk`. Terraform defines the index for new deployments. The manual commands below apply to an existing `Products` table outside the stack.

For a table using on-demand capacity, create the index in the target AWS account and region:

```sh
aws dynamodb update-table --table-name Products \
  --attribute-definitions AttributeName=catalogPk,AttributeType=S AttributeName=id,AttributeType=S \
  --global-secondary-index-updates '[{"Create":{"IndexName":"ProductsByCatalog","KeySchema":[{"AttributeName":"catalogPk","KeyType":"HASH"},{"AttributeName":"id","KeyType":"RANGE"}],"Projection":{"ProjectionType":"ALL"}}}]'
```

For a provisioned table, include `ProvisionedThroughput` in the index creation request. Check index status with `aws dynamodb describe-table --table-name Products`. The product service needs `dynamodb:Query` access to the index ARN.

For an existing catalog, prepare a UTF-8 file with one existing product ID per line from an inventory of the table, such as a DynamoDB export. Run the backfill in the same AWS account and region:

```sh
npm run backfill:catalog -w @rps/product -- /absolute/path/product-ids.txt
```

The backfill can be rerun and skips IDs no longer present in the table. During cutover, pause writes from the prior service version while collecting the final ID list, backfilling, and switching the API and web client together. The index must be `ACTIVE` and contain the backfilled catalog before the new endpoint serves traffic.

`GET /products` returns `{ "items": [...], "nextCursor": "..." }`. Pass `limit` from 1 to 50 (default 12), optional `search` and `locale` (`tr` or `en`), and the previous response's `nextCursor` as `cursor` to continue. A `null` cursor marks the final page. Start with no cursor when changing the search. The service evaluates substring matches as it reads the catalog index; a rare match can require reading many index entries.
