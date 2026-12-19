#!/usr/bin/env bash
# Start SES email verification (sandbox). Each address gets a verification email to click. Usage: scripts/ses-verify.sh a@x.com b@y.com
set -euo pipefail
REGION="${SES_REGION:-ap-south-1}"
for e in "$@"; do
  aws sesv2 create-email-identity --email-identity "$e" --region "$REGION" >/dev/null 2>&1 && echo "verification email sent to $e" || echo "$e already exists (check status below)"
  aws sesv2 get-email-identity --email-identity "$e" --region "$REGION" --query VerifiedForSendingStatus --output text | sed "s|^|  $e verified: |"
done
