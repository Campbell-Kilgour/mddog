#!/bin/sh
set -eu
version=$(git cliff --bumped-version 2>/dev/null)
cargo release "${version#v}" "$@"
