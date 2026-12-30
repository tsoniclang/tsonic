---
title: "Install and build"
description: "Generate Rust modules in a Cargo project and run the application with Cargo."
spec: ["LANGUAGE.md", "../../cli/command/design/21-command.md", "../../compilers/shared/design/HLD.md"]
---

## Setup

Use matching 0.3.0 versions of the launcher, backend and host compiler.

### 1. Platform

Use Linux x64 with glibc 2.39 or later, or macOS 13.5 or later on
Apple silicon. Use Node 26.13.1 or a later Node 26 release for the
launcher. On a Mac install arm64 tools and run npm in a native terminal.
Check `node -p process.arch` for `arm64` before installing packages.

Install [Rust and Cargo](https://www.rust-lang.org/tools/install)
after choosing a [build host](../start/install.md). Use Rust 1.98.1 or
later and edition 2024. Install a C toolchain for linking. On Ubuntu
use `build-essential`. On macOS use the Xcode command line tools.
The Mac host reported by `rustc -vV` should be `aarch64-apple-darwin`.

Both `check` and `build` require Cargo and `rustc`. Reading imported
crates also needs `rustdoc` from the selected toolchain. For standard library imports, install the
matching sources with `rustup component add rust-src`. The reader can
also use matching `rust-docs-json` for the host when available.

In an empty folder run the following command. Skip it if you already
have a Cargo project.

```sh
cargo init --bin --name app
```

Move the sample `src/main.rs` outside `src`. The program’s entry will
come from the generated files. Keep `Cargo.toml` at the package root.

### 2. Tsonic

Skip `npm init` if you have a `package.json`. Keep optional dependencies
enabled so npm can install the compiler for your host.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/rust
npm install @tsonic/common
npx tsonic new rust
```

`new` writes `src/main.ts`, `tsonic.json` and `tsconfig.json`.
To [add Rust to an existing Tsonic project](../command-line/new.md#keep-existing-files),
add `"rust"` to `targets`. Run `npx tsonic help rust` to see the setup
instructions again. The settings also [turn on the common library](../start/install.md#turn-on-the-common-library).

### 3. Connect the runtime

In `Cargo.toml`, keep the package table and add the binary entry.

```toml
[[bin]]
name = "app"
path = "out/rust/main.rs"
```

For [library exports](first-library.md), use a `[lib]` table with
`path = "out/rust/lib.rs"` in place of the binary table. Adjust the
path if you change the [output folder](../modules/settings.md#set-the-entry-and-the-output-folder).

The default Cargo panic strategy works. To reduce the size of a release
binary you can set `panic = "abort"` under `[profile.release]` in the
root manifest. A Rust panic will then end the process without unwinding.
Ordinary Tsonic failures still use the generated error path.

Add the runtime and the platform package from the npm installation. `@tsonic/common` brings the platform package with it.
Generated Rust calls `libc` directly, so the application needs its own
dependency on that crate. Use the same runtime path for
[native libraries](libraries.md).

```sh
cargo add --path node_modules/@tsonic/rust/runtime
cargo add --path node_modules/@tsonic/platform-rust
cargo add libc@0.2
cargo fetch
```

**Check the dependencies before running a source check.** Reading
an imported crate uses `rustdoc`. Cargo can run build scripts and
procedural macros from dependencies with your permissions during
`check` as well as `build`.

### Where type information goes

Tsonic asks Cargo to inspect dependencies offline using `Cargo.lock`.
Run `cargo fetch` again after changing dependencies. The reader keeps
type information and Cargo build files under `target/tsonic/read`,
separate from the generated program. A source check can write to this
cache. Changing a feature, dependency or toolchain can require another
inspection. Crates with build scripts or procedural macros may require
a fresh inspection on each check.

## Build

### 1. Tsonic writes the files

```sh
npx tsonic check
npx tsonic build
```

`new` wrote the entry, the target and the two entries for the common library
into `tsonic.json`.
The build writes Rust modules, `main.rs` and `manifest.json` under
`out/rust`. It prints the Cargo command and stops. Keep your own source
and the Cargo files outside the generated folder. A successful build
replaces that folder.

### 2. The platform builds them

```sh
cargo build --release
cargo run --release --bin app
```

The starter program exits without printing anything. The binary goes
in `target/release`. After editing Tsonic source, rerun the Tsonic build
before Cargo. Keep `Cargo.lock` so the reader and Cargo use the same
dependency versions.

## Local files

Keep the project manifest and lock files. Add these directories to your existing `.gitignore` if needed.

```text
/node_modules/
/out/
/target/
```
