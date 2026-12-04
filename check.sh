#!/bin/sh
# --no-plugin skips the plugin checks, which don't depend on the platform. CI's Windows job uses it.
set -e
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
if [ "${1-}" != --no-plugin ]; then
  plugins/claude-code/check.sh
fi
