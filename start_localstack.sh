#!/bin/sh
# Use the LocalStack CLI's saved login or LOCALSTACK_AUTH_TOKEN.
export AWS_ACCESS_KEY_ID="test"
export AWS_SECRET_ACCESS_KEY="test"
export AWS_DEFAULT_REGION="us-east-2"
export LOCALSTACK_SNAPSHOT_FLUSH_INTERVAL=600
export LOCALSTACK_PERSISTENCE=1

# Set the CLI gateway explicitly so Docker doesn't also publish privileged port 443.
GATEWAY_LISTEN=127.0.0.1:4566 localstack start -d
