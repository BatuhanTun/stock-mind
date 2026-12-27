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

From the repository root, use Node.js 24, Bash, and `zip` to prepare the deployment artifacts:

```sh
npm ci
npm run build:deploy
```

Then use Terraform 1.11 or later with AWS credentials for the target account:

```sh
npm run deploy:validate
npm run deploy:plan
terraform apply deploy.tfplan
terraform output -raw web_url
```

The `deploy:validate` script initializes the Terraform modules and providers and validates the configuration. The `deploy:plan` script runs the same validation before creating `deploy.tfplan`. Review the plan before applying it.

If you use a named AWS CLI profile, set `AWS_PROFILE` to the target profile before planning and applying. For an IAM Identity Center profile, sign in with `aws sso login --profile <profile>` first.

The build produces `.artifacts/api.zip` and `.artifacts/web/`. Keep both for the plan and apply. Terraform uploads the Lambda package and publishes the web files as S3 objects. Rebuild the artifacts before planning a code update. The default environment is `dev`. For another environment, run `npm run deploy:plan -- -var='environment=prod'` and use a separate Terraform state. The stack creates new, environment-prefixed DynamoDB tables and S3 buckets.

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
