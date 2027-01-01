#!/bin/sh
# Rust source checks apply to the workspace, leaving the lints of dependencies intact.
exec "$@" --force-warn=dead_code
