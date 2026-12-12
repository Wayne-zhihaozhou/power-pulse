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

# Build the release APKs. Keep this a normal (non-exec) call so the V1 signing step
# below can run afterwards when it is available.
./gradlew --no-daemon -PuseExperimentalHermesBundle=false "${gradlew_args[@]}" :app:assembleRelease "$@"

# AGP in this project signs release APKs with the V2/V3 schemes only. That is because
# the bundled build-tools ship an apksig that treats JAR (v1) signing as needed only
# for Android < 7, and the app targets minSdk 24 — so v1 is silently dropped. Some
# installers / stores require a JAR signature, so re-sign each signed release APK to
# ADD the V1 scheme alongside V2/V3 using the SAME release key (keeps signing-key /
# version-upgrade continuity). Skips cleanly when no release creds were supplied.
if [ -n "${RELEASE_STORE_FILE:-}" ] && [ -n "${RELEASE_KEY_ALIAS:-}" ]; then
  # Resolve apksigner from the SDK (local.properties / env), falling back to common paths.
  sdk_dir="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
  if [ -z "$sdk_dir" ] && [ -f local.properties ]; then
    sdk_dir="$(sed -n 's/^sdk.dir=//p' local.properties | tr -d '\r')"
  fi
  apksigner_bin=""
  for tool in "${sdk_dir}/build-tools/35.0.0/apksigner" "${sdk_dir}/build-tools/34.0.0/apksigner"; do
    if [ -x "$tool" ]; then apksigner_bin="$tool"; break; fi
  done

  store_path="app/${RELEASE_STORE_FILE}"

  for apk in app/build/outputs/apk/release/*.apk; do
    case "$apk" in *-unsigned.apk) continue ;; esac   # only AGP-signed release artifacts
    [ -e "$apk" ] || continue
    if [ -n "$apksigner_bin" ]; then
      "$apksigner_bin" sign \
        --min-sdk-version 23 \
        --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
        --ks "$store_path" --ks-pass "pass:${RELEASE_STORE_PASSWORD}" \
        --ks-key-alias "${RELEASE_KEY_ALIAS}" \
        --out "${apk}.signed.tmp" "$apk" \
        && mv -f "${apk}.signed.tmp" "$apk" \
        || { echo "apksigner failed for $apk" >&2; rm -f "${apk}.signed.tmp"; exit 1; }
    else
      echo "warning: apksigner not found under the SDK; leaving $apk unchanged" >&2
    fi
  done
fi
