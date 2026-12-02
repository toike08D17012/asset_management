#!/usr/bin/env bash
# 本番モードでビルド・起動する
#   ./scripts/prod-up.sh          バックグラウンド起動 (-d)
#   ./scripts/prod-up.sh --fg     フォアグラウンド起動 (tmux 向け。Ctrl-c で停止)
#   その他の引数は docker compose up にそのまま渡す
set -euo pipefail
self="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
cd "$(dirname "$self")/../docker"

detach=(-d)
args=()
for arg in "$@"; do
  case "$arg" in
    --fg|--foreground) detach=() ;;
    -h|--help) sed -n '2,5p' "$self"; exit 0 ;;
    *) args+=("$arg") ;;
  esac
done

if [[ ! -f .env.prod ]]; then
  echo "[prod-up] docker/.env.prod を生成します (SESSION_SECRET はランダム値)"
  umask 077
  printf 'SESSION_SECRET=%s\nCOOKIE_SECURE=false\n' "$(openssl rand -base64 48 | tr -d '\n')" > .env.prod
fi

compose=(docker compose -f docker-compose.prod.yml --env-file .env.prod)

if [[ ${#detach[@]} -eq 0 ]]; then
  # フォアグラウンド: Ctrl-c で止めた後もコンテナを残さない
  trap '"${compose[@]}" down' EXIT
  "${compose[@]}" up --build "${args[@]}"
else
  "${compose[@]}" up -d --build "${args[@]}"
  "${compose[@]}" ps
fi
