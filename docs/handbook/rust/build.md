---
title: "Install and build"
description: "Generate Rust source in a Cargo project. Build and run the application with Cargo."
spec: ["lld/13-modules.md", "lld/21-command.md", "lld/24-native-targets.md"]
---

## Setup

This target is under development. Its backend is outside the 0.3.0 npm release. The commands below assume access to the development package.

### 1. Platform

Install [Rust and Cargo](https://www.rust-lang.org/tools/install) on the [build host](../start/install.md). Use Rust 1.98.1 or later with edition 2024. For standard library imports install `rust-src` with `rustup component add rust-src`. In an empty folder use [cargo init](https://doc.rust-lang.org/cargo/commands/cargo-init.html). Remove the sample entry so Cargo has only the generated entry. Skip these commands in an existing project.

```sh
cargo init --bin --name app
rm src/main.rs
```

### 2. Tsonic

Use `npx tsonic help rust` after installation to print the setup steps and the address of this page.

Skip `npm init` if you have a `package.json`. Install pure Tsonic libraries such as JSON with npm. The command `new` writes only `tsonic.json`, `src/main.ts` and `tsconfig.json`.

`npx tsonic build` writes the target files, prints the next command and stops. Run Cargo yourself. Keep platform options in `Cargo.toml`. Tsonic passes no options to the platform tool. To [add a second target](../command-line/new.md#keep-existing-files), keep your existing source and edit `targets`.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/rust
npm install @tsonic/json
npx tsonic new rust
```

### 3. Connect the runtime

In `Cargo.toml` set the binary path and release profile as follows. In an existing project choose a distinct binary name and use `cargo run --release --bin app` to select it.

```toml
[[bin]]
name = "app"
path = "out/rust/main.rs"

[profile.release]
panic = "abort"
```

For a [library](first-library.md), use `[lib]` with `path = "out/rust/lib.rs"` in place of the binary table. Adjust the path if you change the output folder.

**Check the dependencies before running even a source check.** Reading an imported crate uses `rustdoc`. Cargo can run build scripts and procedural macros from that crate and its dependencies with your permissions during `check`.

```sh
cargo add --path node_modules/@tsonic/rust/runtime
cargo fetch
```

## Build

### 1. Tsonic writes the files

```sh
npx tsonic check
npx tsonic build
```

### 2. The platform builds them

```sh
cargo build --release
cargo run --release
```

The default settings are `{ "main": "src/main.ts", "targets": ["rust"] }`. Tsonic writes Rust sources including `main.rs` and `manifest.json` under `out/rust`. Cargo reads the generated files and writes the release build under `target/release`. After changing Tsonic source, run the Tsonic build again before using Cargo. Keep `Cargo.lock` so the reader and Cargo agree on the dependencies.

For a Rust caller, [select exported functions](first-library.md). For other Tsonic packages, use [a source library](../modules/writing-libraries.md) with its [native modules](libraries.md).
