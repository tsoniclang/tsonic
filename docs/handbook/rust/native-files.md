---
title: "Write native files"
description: "Use a local Rust function, then ship a native operation in an npm package and test it from an application."
spec: ["BOUNDARIES.md", "LANGUAGE.md"]
---

## Give a program a native function

In the [application project](build.md), put the public function in `src/render.rs`.

```rust
pub fn half(n: i32) -> i32 { n / 2 }
```

Declare it in `src/render.rust.ts`. Import the function from the file and
name it in `binds`.

```ts sketch
import { half as host } from "./render.rs";
import { attr, native } from "lang:attributes";
attr(native({
    binds: host, thread: "any", requires: "nothing", fails: false
}), {
    n: native({ keeps: false, escapes: "no" })
});
export declare function half(n: int32): int32;
```

The attribute on `half` states which threads may call the operation
and what it requires, retains and returns. This operation keeps
nothing, has no precondition and cannot fail.

Replace `src/main.ts` with this caller. The import leaves out the suffix
of the target.

```ts sketch
import { half } from "./render.ts";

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

The application exits silently. Keep the native source and its [contract](../modules/external.md) with your program.

## Supply a native function in an npm package

A shop packs twelve items in each box. The package returns the number
of completely filled boxes. Create a folder called `box-count` alongside
the application and work in that folder.

Use this `package.json`. Include the Tsonic source and the files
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

Declare the public function in `src/index.ts`. This package has only the
Rust target, so the file needs no suffix.

```ts sketch
import { count as host } from "./boxes.rs";
import { attr, native } from "lang:attributes";
attr(native({
    binds: host, thread: "any", requires: "nothing", fails: false
}), {
    items: native({ escapes: "no", keeps: false })
});
export declare function count(items: uint32): uint32;
```

The divisor is always twelve. A nonnegative input in range always
produces a result in range.

### Give Cargo a crate root

Put the implementation in `src/boxes.rs`.

```rust
pub fn count(items: u32) -> u32 {
    items / 12
}
```

The package provides a crate. Name its native modules in `src/lib.rs`.

```rust
pub mod boxes;
```

Create `Cargo.toml`. This implementation uses only Rust integers.

```toml
[package]
name = "parcel-box-count"
version = "1.0.0"
edition = "2024"
publish = false

[lib]
path = "src/lib.rs"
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
