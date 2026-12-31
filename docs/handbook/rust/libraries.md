---
title: "Libraries and native files"
description: "Use js: and node: modules, add crates and read Rust declarations."
spec: ["BOUNDARIES.md", "LANGUAGE.md"]
---

## Install dependencies

Start with the [application project](build.md). The Tsonic libraries are
source packages. npm installs them, and the compiler writes Rust for the
parts your program uses. Besides the runtime, `@tsonic/platform-rust` and
`libc` from the project setup, `Cargo.toml` needs no entry for them.

```sh
npm install @tsonic/globals-native @tsonic/node-native @tsonic/json
```

A package from npm with Rust files of its own is a crate. Add it with
`cargo add --path`, as for the [box counter](native-files.md#pack-and-test-the-installed-files).
If an entry is missing, the compiler reports `RUST_LINK` with the command
to run.

The application and its crates must use the same runtime from
`node_modules/@tsonic/rust/runtime`. Keep the [runtime dependency](build.md#3-connect-the-runtime)
and `Cargo.lock` in sync when you change installed versions.

## Import Rust standard library declarations

For Tsonic imports from `core`, `alloc` or `std` (including submodules
such as `std::fs`), run `rustup component add rust-src` with the project
toolchain selected. A matching `rust-docs-json` installation also works
when targeting the host. For a standalone toolchain, install matching
sources under `lib/rustlib/src/rust/library` and set `RUSTDOC` to the
absolute path of its `bin/rustdoc` with the same binary on `PATH`.

## Use globals and Node modules

The `js:` and `node:` names stay the same in Tsonic source. Each
installed package supplies the implementations for this target.
Put this program in `src/main.ts`.

```ts {file="main.ts" target="rust" prints="today.json 360\n"}
import { console } from "js:console";
import { basename, join } from "node:path";
import { parse } from "@tsonic/json";

type Order = { price: int32, quantity: int32 };

export function main(): void {
    const order = parse<Order>('{"price":120,"quantity":3}');
    const file = join("orders", "today.json");
    const total = order.price * order.quantity;
    console.log(`${basename(file)} ${total}`);
}
```

```sh
npx tsonic check
npx tsonic build
cargo run --release
```

The application prints `today.json 360`. See [Node modules](../libraries/modules.md)
for the shared API and [typed JSON](../libraries/json.md) for more on
records and validation.

## Import a crate

Add the crate to `Cargo.toml` and import it by its module path. The
compiler reads its declarations with `rustdoc`.

```sh
cargo add libm@0.2
cargo fetch
```

```ts sketch
import { hypot } from "libm";

export function distance(x: float64, y: float64): float64 {
    return hypot(x, y);
}
```

Crates that build C code need a C compiler and the development files that
their documentation names. The Tsonic libraries need none beyond the
linker of the Rust setup.
