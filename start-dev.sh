#!/bin/sh
# Docker owns dependency installation and both app servers.
set -eu
cd "$(dirname "$0")"
if [ ! -f .env ]; then
  echo 'Create .env from .env.example and enter your Spotify credentials first.'
  exit 1
fi
exec docker compose up --build
