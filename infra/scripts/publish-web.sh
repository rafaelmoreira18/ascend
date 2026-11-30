#!/usr/bin/env bash
# Publishes a built web app (apps/web/dist by default) to the stage's bucket and invalidates CloudFront.
#
#   infra/scripts/publish-web.sh dev [path/to/dist]
set -euo pipefail
USAGE_ARGS="[dist-dir]"
source "$(dirname "$0")/_lib.sh"

dist="${2:-apps/web/dist}"
if [ ! -f "$dist/index.html" ]; then
  echo "$dist/index.html not found: build the web first (npm run build -w @ascend/web)" >&2
  exit 1
fi

bucket="$(stack_output WebBucketName)"
distribution="$(stack_output DistributionId)"

# 1. Hashed assets first and never deleted: a browser still holding the previous shell keeps finding
#    the chunks it references. They are tiny; prune the prefix by hand once in a while.
if [ -d "$dist/assets" ]; then
  aws s3 sync "$dist/assets" "s3://$bucket/assets" \
    --cache-control "public, max-age=31536000, immutable" --no-progress
fi

# 2. Then the shell (index.html, service worker, manifest, icons), which must always be revalidated.
aws s3 sync "$dist" "s3://$bucket" --exclude "assets/*" --delete \
  --cache-control "no-cache" --no-progress

# The CLI does not know this extension and would store it as binary/octet-stream.
if [ -f "$dist/manifest.webmanifest" ]; then
  aws s3 cp "$dist/manifest.webmanifest" "s3://$bucket/manifest.webmanifest" \
    --content-type "application/manifest+json" --cache-control "no-cache" --no-progress
fi

# 3. The edge caches by origin headers already; the invalidation makes the switch immediate.
invalidation="$(aws cloudfront create-invalidation --distribution-id "$distribution" --paths '/*' \
  --query 'Invalidation.Id' --output text)"
echo "Waiting for invalidation $invalidation"
aws cloudfront wait invalidation-completed --distribution-id "$distribution" --id "$invalidation"

echo "Published to $(stack_output SiteUrl)"
