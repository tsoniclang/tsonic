---
title: "Call from the host"
description: "Use the exported symbol of a generated library from another Cargo project and handle a checked failure."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/03-ownership.md"]
---

## Find the function

Build the [postage library](first-library.md). From the `postage` folder
create a second package alongside it.

```sh
cargo new --bin ../caller
cd ../caller
cargo add --path ../postage
```

Add the following table to the caller’s `Cargo.toml`. The root package
controls the release profile for the build.

```toml
[profile.release]
panic = "abort"
```

In `../postage/out/rust/manifest.json`, find the `exports` row with
`name` equal to `charge`. This one-function example uses `entry_0`.
Read `symbol` again after changing the selection. The Cargo dependency
name gives the first part of the Rust path.

## Match the arguments

A `uint32` input becomes a `u32`. A synchronous checked calculation
returns a `Result` whose error is a `tsonic_runtime::Failure`.
Replace `src/main.rs` in the caller with this program.

```rust
use postage::entry_0 as charge;

fn main() {
    match charge(4u32) {
        Ok(cents) => println!("{cents}"),
        Err(error) => panic!("{error}"),
    }
    match charge(u32::MAX) {
        Err(_) => println!("overflow"),
        Ok(_) => panic!("Expected an overflow"),
    }
}
```

## Check the result

```sh
cargo run --release
```

The first call returns 325 cents. The second call overflows during
multiplication. Both results reach the caller.

```text
325
overflow
```

## Call a library with tasks

Check the generated declaration for references and lifetime parameters.
A returned loan can live only as long as its source. Keep the runtime’s
`Owned` or `Borrowed` wrapper where the public signature uses it.

A `waits` entry needs the Tsonic loop. At the outer edge of the Rust
application use `tsonic_runtime::start::finish` to drive the future to a
result. For a synchronous entry that starts work, use
`tsonic_runtime::start::enter` around the call. Give the caller a direct
dependency on the [same runtime](build.md#3-connect-the-runtime) if it
names these functions.

Add this function to `postage/src/postage.ts`.

```ts sketch
export async function quote(boxes: uint32): Task<uint32> {
    return charge(boxes);
}
```

Change the selection in `postage/tsonic.json` to
`"exports": { "src/postage.ts": ["charge", "quote"] }`. Rebuild the
library. Check the `quote` row in the manifest. In this example the
symbol is `entry_1` and both `waits` and `fails` are true.

From `caller`, add the runtime used to build `postage`.

```sh
cargo add --path ../postage/node_modules/@tsonic/rust/runtime
```

Replace `src/main.rs` with this caller.

```rust
use postage::entry_1 as quote;
use tsonic_runtime::start::finish;

fn main() {
    match finish(quote(4u32)) {
        Ok(cents) => println!("{cents}"),
        Err(error) => panic!("{error}"),
    }
}
```

Run `cargo run --release` again. The program prints `325`.
