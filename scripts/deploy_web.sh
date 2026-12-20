#!/usr/bin/env bash
# Rebuild and publish only the web app (reads API URL + Amplify app id from cdk-outputs.json written by deploy.sh).
set -euo pipefail
cd "$(dirname "$0")/.."
export AWS_REGION="${AWS_REGION:-ap-south-1}"
API_URL=$(python3 -c "import json;print(json.load(open('cdk-outputs.json'))['SardiSaathi']['ApiUrl'])")
APP_ID=$(python3 -c "import json;print(json.load(open('cdk-outputs.json'))['SardiSaathi']['AmplifyAppId'])")
( cd web && echo "NEXT_PUBLIC_API_URL=$API_URL" > .env.local && npm run build >/dev/null && cd out && rm -f ../../web.zip && zip -qr ../../web.zip . )
J=$(aws amplify create-deployment --app-id "$APP_ID" --branch-name main --output json)
JOB=$(echo "$J" | python3 -c "import json,sys;print(json.load(sys.stdin)['jobId'])")
URL=$(echo "$J" | python3 -c "import json,sys;print(json.load(sys.stdin)['zipUploadUrl'])")
curl -sS -T web.zip "$URL" >/dev/null && aws amplify start-deployment --app-id "$APP_ID" --branch-name main --job-id "$JOB" >/dev/null
rm -f web.zip; echo "published job $JOB"
