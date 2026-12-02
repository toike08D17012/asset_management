#!/usr/bin/env bash
# 本番モードでビルド・起動する
set -euo pipefail
cd "$(dirname "$0")/../docker"

if [[ ! -f .env.prod ]]; then
  echo "[prod-up] docker/.env.prod を生成します (SESSION_SECRET はランダム値)"
  umask 077
  printf 'SESSION_SECRET=%s\nCOOKIE_SECURE=false\n' "$(openssl rand -base64 48 | tr -d '\n')" > .env.prod
fi

docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build "$@"
docker compose -f docker-compose.prod.yml ps
