#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export EXPO_PUBLIC_STAGE=selfhost EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1
node --experimental-strip-types --input-type=module -e 'import { roots } from "./src/helpers/SelfHost.ts"; roots()'
# Metro can reuse a previous export's EXPO_PUBLIC values across builds.
# Isolate caches so parallel local and self-host builds cannot share endpoints.
build_tmp=$(mktemp -d "${TMPDIR:-/tmp}/b1checkin.XXXXXXXX")
trap 'rm -rf "$build_tmp"' EXIT
export TMPDIR="$build_tmp"
./node_modules/.bin/expo export --platform web --max-workers 2 "$@"
