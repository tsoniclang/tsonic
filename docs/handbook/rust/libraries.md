---
title: "Libraries and native files"
description: "Resolve imports with Cargo, provide a native function and check the interface to a crate."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/14-descriptions.md"]
---

## Install dependencies

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

Install Tsonic libraries with npm. Pure source libraries need no Cargo entry. For a library with native Rust code, add its local crate by path. For example, to use `node:` modules run these commands.

```sh
npm install @tsonic/node-rust
cargo add --path node_modules/@tsonic/node-rust
cargo fetch
```

Keep platform crate dependencies in `Cargo.toml`. Reference the same npm-installed runtime by path in every crate that uses it. Run `cargo add --path node_modules/@tsonic/rust/runtime` in the project.

The compiler uses the locked dependencies and enabled features from Cargo. The reader checks a crate's public signatures with `rustdoc` during both `check` and `build`. [Checking a project can run crate code](build.md#check-build-and-run). The reader needs a supported documentation format even when a newer compiler can build the generated Rust.

## Write a native file

For the [external declaration](../modules/external.md) `export declare function half(n: int32): int32;` in `src/render.ts`, put this function in `src/render.rs`.

```rust
pub fn half(n: i32) -> i32 { n / 2 }
```

Include `src/render.rules.json`. State that there is no extra precondition when that is true. Supply the failure and thread facts even for a safe Rust function.

An application compiles the native file in place. In a source library expose the native modules from `src/native.rs`. For a file at `src/fs/file.rs` the module declaration is as follows.

```rust
#[path = "fs/file.rs"] pub mod fs_file;
```

A feature can guard a whole native module. Enable the feature in Cargo if a call reaches that module. Keep program-specific records, classes and unions on the Tsonic side. Pass individual values or a generic argument through the native file.
