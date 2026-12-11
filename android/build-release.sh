#!/usr/bin/env bash
# One-command signed release build for Power Pulse.
# Reproducible: always starts from android/ and sources the local signing .env,
# so the two classic pitfalls (wrong CWD / relative keystore path) are handled here.
set -euo pipefail

# Resolve this script's directory and start gradle from there (works under bash and dash).
cd "$(dirname "$0")" || exit 1   # ★必须从 android/ 启动 gradlew，否则找不到 settings.gradle

# Load signing keys (RELEASE_STORE_FILE / RELEASE_*). Keystore path is absolute,
# so it resolves correctly regardless of the caller's working directory.
if [ -f "app/.env" ]; then
  # shellcheck disable=SC1090
  . "./app/.env"
  export RELEASE_STORE_FILE RELEASE_STORE_PASSWORD RELEASE_KEY_ALIAS RELEASE_KEY_PASSWORD
fi

exec ./gradlew --no-daemon :app:assembleRelease \
  -PuseExperimentalHermesBundle=false "$@"
