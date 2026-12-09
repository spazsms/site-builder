#!/bin/sh
# Runs the asset pipeline (packages/asset-pipeline) as a container on the local Supabase network, where
# the edge functions reach it as http://site-builder-asset-pipeline:8080 (see supabase/config.jsonc).
#   pipeline.sh start | stop
set -eu
NAME=site-builder-asset-pipeline
NETWORK=supabase_network_site-builder

case "${1:-}" in
  start)
    docker build -q -t "$NAME" "$(dirname "$0")/../../../packages/asset-pipeline" >/dev/null
    docker rm -f "$NAME" >/dev/null 2>&1 || true
    # `kong:8000` is the gateway the edge functions sign their Storage URLs with. Local token only.
    docker run -d --name "$NAME" --network "$NETWORK" --memory 1g --restart unless-stopped \
      -e PIPELINE_TOKEN=local-only-pipeline-token -e ALLOWED_HOSTS=kong:8000 "$NAME" >/dev/null
    echo "Asset pipeline running as $NAME"
    ;;
  stop)
    docker rm -f "$NAME" >/dev/null 2>&1 || true
    ;;
  *)
    echo "Usage: pipeline.sh start|stop" >&2
    exit 2
    ;;
esac
