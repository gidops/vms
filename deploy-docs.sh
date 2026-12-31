#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Deploy the API reference (apps/docs) to its standalone S3 + CloudFront
# hosting (docs-hosting/). Independent of vms-deploy.sh and of the VMS stack:
# run it whenever the API docs change, regardless of whether the VMS
# environment is up.
#
#   1. terraform -chdir=docs-hosting apply   (once, or after infra changes)
#   2. ./deploy-docs.sh
#
# Requires: node (nvm), terraform, aws CLI with the platta-nonprod SSO
# profile logged in (`aws sso login --profile platta-nonprod`).
# ---------------------------------------------------------------------------
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROFILE="${AWS_PROFILE:-platta-nonprod}"

say() { printf '\n==> %s\n' "$*"; }

say "Reading docs-hosting outputs"
BUCKET="$(terraform -chdir="$ROOT/docs-hosting" output -raw bucket_name)"
DIST_ID="$(terraform -chdir="$ROOT/docs-hosting" output -raw distribution_id)"
URL="$(terraform -chdir="$ROOT/docs-hosting" output -raw docs_url)"

say "Regenerating the OpenAPI spec + Postman collection from the code"
(cd "$ROOT" && npm run docs:api)

say "Building the static export"
rm -rf "$ROOT/apps/docs/out" "$ROOT/apps/docs/.next"
(cd "$ROOT/apps/docs" && DOCS_OUTPUT=export npx next build)

# The root route handler exports as an extensionless "index"; CloudFront's
# default_root_object expects index.html.
mv "$ROOT/apps/docs/out/index" "$ROOT/apps/docs/out/index.html"

say "Syncing to s3://$BUCKET"
aws s3 sync "$ROOT/apps/docs/out" "s3://$BUCKET" --delete --profile "$PROFILE"

say "Invalidating CloudFront ($DIST_ID)"
aws cloudfront create-invalidation \
  --distribution-id "$DIST_ID" \
  --paths "/*" \
  --profile "$PROFILE" \
  --query 'Invalidation.{Id:Id,Status:Status}' \
  --output table

say "Done: $URL"
