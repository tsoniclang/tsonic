---
title: "Install and build"
description: "Generate Rust source in a Cargo project. Build and run the application with Cargo."
spec: ["lld/13-modules.md", "lld/21-command.md", "lld/24-native-targets.md"]
---

## Prepare a Cargo project

Install [Rust and Cargo](https://www.rust-lang.org/tools/install) on the [build host](../start/install.md). Use Rust 1.98.1 or later with edition 2024. For imports from the Rust standard library install the `rust-src` component. Start in an empty project folder.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/rust
npx tsonic new
cargo fetch
```

With several backends use `npx tsonic new rust`. The command creates a `Cargo.toml` with a binary entry pointing to the generated program and a dependency on `tsonic_runtime`. If you have a manifest already, keep it and add the lines printed by `new`. Store crate versions, features and release settings there.

## Check, build and run

**Check the dependencies before running even a source check.** Reading an imported crate uses `rustdoc`. Cargo can run build scripts and procedural macros from that crate and its dependencies with your permissions during `check`.

```sh
npx tsonic check
npx tsonic build
cargo build --release
cargo run --release
```

The default settings are `{ "main": "src/main.ts", "targets": ["rust"] }`. Tsonic writes Rust sources including `main.rs` and `manifest.json` under `out/rust`. Cargo reads the generated files and writes the release build under `target/release`. After changing Tsonic source, run the Tsonic build again before using Cargo. Keep `Cargo.lock` so the reader and Cargo agree on the dependencies.

For a Rust caller, [select exported functions](first-library.md). For other Tsonic packages, use [a source library](../modules/writing-libraries.md) with its [native modules](libraries.md).
