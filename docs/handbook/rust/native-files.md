---
title: "Write native files"
description: "Use a local Rust function, then ship a native operation in an npm package and test it from an application."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/14-descriptions.md"]
---

## Give a program a native function

In the [application project](build.md), put this declaration in `src/render.ts`.

```ts sketch
export declare function half(n: int32): int32;
```

Put its implementation in `src/render.rs`.
The compiler points to the local file from the generated crate. Keep
the file in your source directory.

```rust
pub fn half(n: i32) -> i32 { n / 2 }
```

In `src/render.rules.json`, say which threads may call the operation
and what it requires, retains and returns. This operation keeps
nothing, has no precondition and cannot fail.

```json
{
    "half": {
        "thread": "any",
        "requires": "nothing",
        "fails": false,
        "inputs": [{ "keeps": false, "escapes": "no" }]
    }
}
```

Replace `src/main.ts` with this caller.

```ts sketch
import { half } from "./render";

export function main(): void {
    if (half(42) !== 21) {
        throw new Error("Bad half");
    }
}
```

```sh
npx tsonic check
npx tsonic build
cargo run --release
```

The application exits silently. The [rules](../modules/external.md)
describe the contract with the caller. Keep the declaration, the
implementation and the rules together when you change it.

The generated crate refers to the file in your project. Keep
`src/render.rs` in version control alongside its declaration and rules.

## Supply a native function in an npm package

A shop packs twelve items in each box. The package returns the number
of completely filled boxes. Create a folder called `box-count` alongside
the application and work in that folder.

Use this `package.json`. Include the Tsonic source, rules and the files
the platform needs after installation.

```json
{
    "name": "@parcel/box-count",
    "version": "1.0.0",
    "files": ["src", "tsonic.json", "Cargo.toml"]
}
```

Create `tsonic.json` with the same package name.

```json
{
    "name": "@parcel/box-count",
    "targets": ["rust"]
}
```

The package entry is `src/index.ts`.

```ts sketch
export declare function count(items: uint32): uint32;
```

In `src/index.rules.json`, describe the operation. The divisor is always
twelve. A nonnegative input in range always produces a result in range.

```json
{
    "count": {
        "thread": "any",
        "requires": "nothing",
        "fails": false,
        "inputs": [{ "escapes": "no", "keeps": false }]
    }
}
```

### Give Cargo a crate root

Put the implementation in `src/index.rs`.

```rust
pub fn count(items: u32) -> u32 {
    items / 12
}
```

The package provides a crate. Expose its native module from
`src/native.rs`.

```rust
#[path = "index.rs"]
pub mod index;
```

For a file below a subfolder, join the path components below `src`
with underscores for the module name. For example, the line for
`src/text/render.rs` is `#[path = "text/render.rs"] pub mod text_render;`.

Create `Cargo.toml`. This implementation uses only Rust integers.

```toml
[package]
name = "parcel-box-count"
version = "1.0.0"
edition = "2024"
publish = false

[lib]
path = "src/native.rs"
```

## Pack and test the installed files

From `box-count`, build the native project and make a local npm archive.

```sh
cargo build --release
npm pack
```

Back at the application root, install that archive. Use the
installed copy for the platform dependency too.

```sh
npm install ../box-count/parcel-box-count-1.0.0.tgz
cargo add --path node_modules/@parcel/box-count
cargo fetch
```

Replace `src/main.ts` in the application with this program.

```ts sketch
import { count } from "@parcel/box-count";

export function main(): void {
    if (count(38) !== 3 || count(11) !== 0) {
        throw new Error("Box count");
    }
}
```

```sh
npx tsonic check
npx tsonic build
cargo run --release
```

Both checks pass silently. After changing the package, rebuild it,
pack and install the new version and run the application again.

## Waiting on a descriptor

On the program loop, `tsonic_runtime::wait::readable`, `writable` and
`watch` borrow the descriptor from registration, even before the first poll.
Before closing or replacing it, drop each pending readiness future, call
`cancel()` on each active watch, or use `interrupt(fd)` to wake both directions.

```rust
use std::os::{fd::AsRawFd, unix::net::UnixStream};
use tsonic_runtime::{Failure, wait};

fn close_with_waiter(socket: UnixStream) -> Result<(), Failure> {
    let fd = socket.as_raw_fd();
    let pending = wait::readable(fd)?;
    wait::interrupt(fd)?;
    drop(socket);
    drop(pending);
    Ok(())
}
```
