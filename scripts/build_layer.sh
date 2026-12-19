#!/usr/bin/env bash
# Build the Lambda dependency layer (Python 3.12, arm64) without Docker.
set -euo pipefail
cd "$(dirname "$0")/../backend"
rm -rf build/layer && mkdir -p build/layer/python
python3 -m pip install -q -r requirements.txt --target build/layer/python \
  --platform manylinux2014_aarch64 --python-version 3.12 --implementation cp --only-binary=:all: --upgrade
# boto3/botocore are in the Lambda runtime already; drop them to keep the layer small
rm -rf build/layer/python/boto3* build/layer/python/botocore* build/layer/python/s3transfer* build/layer/python/*.dist-info/../__pycache__
find build/layer -name "__pycache__" -type d -prune -exec rm -rf {} +
du -sh build/layer
