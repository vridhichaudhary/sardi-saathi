#!/usr/bin/env bash
# One command: build layer -> CDK deploy backend -> build web with the API URL -> publish to Amplify Hosting.
# Usage: SENDER_EMAIL=you@x.com [PRIMARY_EMAIL=..] [BACKUP_EMAIL=..] [BEDROCK_MODEL_ID=..] [BEDROCK_REGION=..] scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
: "${SENDER_EMAIL:?set SENDER_EMAIL to an SES-verified address}"
export AWS_REGION="${AWS_REGION:-ap-south-1}" AWS_DEFAULT_REGION="${AWS_REGION:-ap-south-1}"
export CDK_DEFAULT_REGION="$AWS_REGION" CDK_DEFAULT_ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"

echo "==> 1/4 layer";   ./scripts/build_layer.sh >/dev/null
echo "==> 2/4 backend (CDK)"
( cd infra && npm ci --no-audit --no-fund >/dev/null && npx cdk bootstrap "aws://$CDK_DEFAULT_ACCOUNT/$AWS_REGION" >/dev/null 2>&1 || true
  npx cdk deploy --require-approval never --outputs-file ../cdk-outputs.json \
    -c senderEmail="$SENDER_EMAIL" -c demoPrimaryEmail="${PRIMARY_EMAIL:-$SENDER_EMAIL}" -c demoBackupEmail="${BACKUP_EMAIL:-${PRIMARY_EMAIL:-$SENDER_EMAIL}}" \
    -c bedrockModelId="${BEDROCK_MODEL_ID:-apac.amazon.nova-lite-v1:0}" -c bedrockRegion="${BEDROCK_REGION:-ap-south-1}" )
API_URL=$(python3 -c "import json;print(json.load(open('cdk-outputs.json'))['SardiSaathi']['ApiUrl'])")
APP_ID=$(python3 -c "import json;print(json.load(open('cdk-outputs.json'))['SardiSaathi']['AmplifyAppId'])")
WEB_URL=$(python3 -c "import json;print(json.load(open('cdk-outputs.json'))['SardiSaathi']['WebUrl'])")

echo "==> 3/4 web build"
( cd web && echo "NEXT_PUBLIC_API_URL=$API_URL" > .env.local && npm ci --no-audit --no-fund >/dev/null && npm run build >/dev/null && cd out && rm -f ../../web.zip && zip -qr ../../web.zip . )

echo "==> 4/4 publish to Amplify Hosting"
J=$(aws amplify create-deployment --app-id "$APP_ID" --branch-name main --output json)
JOB=$(echo "$J" | python3 -c "import json,sys;print(json.load(sys.stdin)['jobId'])")
URL=$(echo "$J" | python3 -c "import json,sys;print(json.load(sys.stdin)['zipUploadUrl'])")
curl -sS -T web.zip "$URL" >/dev/null
aws amplify start-deployment --app-id "$APP_ID" --branch-name main --job-id "$JOB" >/dev/null
rm -f web.zip
echo; echo "API: $API_URL"; echo "WEB: $WEB_URL"
