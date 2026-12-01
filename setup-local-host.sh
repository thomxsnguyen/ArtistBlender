#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! awk '$1 == "127.0.0.1" { for (i=2; i<=NF; i++) if ($i == "artistblender.local") found=1 } END { exit !found }' /etc/hosts; then
  echo 'Adding artistblender.local to your Mac hosts file (administrator password required).'
  printf '\n127.0.0.1 artistblender.local\n' | sudo tee -a /etc/hosts > /dev/null
fi
docker compose -f compose.yaml -f compose.local.yaml up -d --build
echo 'Open http://artistblender.local and sign in again.'
