#!/usr/bin/env bash
# One-command signed release build for Power Pulse.
# Reproducible: always starts from android/ and sources the local signing .env,
# so the two classic pitfalls (wrong CWD / relative keystore path) are handled here.
set -euo pipefail

# Resolve this script's directory and start gradle from there (works under bash and dash).
cd "$(dirname "$0")" || exit 1   # ★必须从 android/ 启动 gradlew，否则找不到 settings.gradle

# Release signing creds come from environment variables, or a local gitignored
# app/.env (kept out of git; CI uses GitHub secrets instead). If none are set the
# build falls back to an unsigned APK.
if [ -f "app/.env" ]; then
  # shellcheck disable=SC1090
  . "./app/.env"
fi
export RELEASE_STORE_FILE RELEASE_STORE_PASSWORD RELEASE_KEY_ALIAS RELEASE_KEY_PASSWORD

# Forward creds as Gradle project properties so build.gradle can read them at
# configuration time (reliable, unlike lazily-evaluated env closures).
gradlew_args=()
for var in RELEASE_STORE_FILE RELEASE_STORE_PASSWORD RELEASE_KEY_ALIAS RELEASE_KEY_PASSWORD; do
  if [ -n "${!var:-}" ]; then gradlew_args+=("-P${var}=${!var}"); fi
done

exec ./gradlew --no-daemon -PuseExperimentalHermesBundle=false "${gradlew_args[@]}" :app:assembleRelease "$@"
