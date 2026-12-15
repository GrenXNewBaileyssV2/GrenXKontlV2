#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required (project requires Node >=20)." >&2
  exit 1
fi

if [ ! -x "$ROOT/node_modules/.bin/pbjs" ] || [ ! -x "$ROOT/node_modules/.bin/pbts" ]; then
  echo "protobufjs-cli is missing. Run: npm install" >&2
  exit 1
fi

cd "$ROOT/WAProto"
"$ROOT/node_modules/.bin/pbjs" -t static-module --no-beautify -w es6 --no-bundle --no-delimited --no-verify --no-comments -o ./index.js ./WAProto.proto
"$ROOT/node_modules/.bin/pbjs" -t static-module --no-beautify -w es6 --no-bundle --no-delimited --no-verify ./WAProto.proto | "$ROOT/node_modules/.bin/pbts" --no-comments -o ./index.d.ts -
node ./fix-imports.js

cd "$ROOT"
npm test
