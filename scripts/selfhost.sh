#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export EXPO_PUBLIC_STAGE=selfhost EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1
node --experimental-strip-types --input-type=module -e 'import { roots } from "./src/helpers/SelfHost.ts"; roots()'
exec ./node_modules/.bin/expo export --clear --platform web --max-workers 2 "$@"
