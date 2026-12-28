---
title: "Libraries and native files"
description: "Use js: and node: modules, select Cargo features and read Rust declarations."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/14-descriptions.md"]
---

## Install dependencies

Start with the [application project](build.md). npm supplies the Tsonic
declarations and source. For a package with native Rust files, add its
crate to the Cargo dependencies as well.
A package written entirely in Tsonic needs only the npm step.

To use `js:globals`, `node:path` and `@tsonic/json`, run these commands
at the application root.

```sh
npm install @tsonic/globals-native @tsonic/node-native @tsonic/json
cargo add --path node_modules/@tsonic/globals-native
cargo add --path node_modules/@tsonic/node-native
cargo add --path node_modules/@tsonic/json
cargo fetch
```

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
import { console } from "js:globals";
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

## Enable the features you use

The Cargo dependencies of the globals and Node packages start with
empty default feature sets. The example above needs no extra feature.
For the modules below, install the matching npm package and run the
command for that row from the application root. If you need more than one
feature on a crate, combine them as in `--features http,crypto`.

| Import | Command |
| --- | --- |
| `node:url` | `cargo add --path node_modules/@tsonic/node-native --features url` |
| `node:util` | `cargo add --path node_modules/@tsonic/node-native --features util` |
| `node:readline` | `cargo add --path node_modules/@tsonic/node-native --features readline` |
| `node:dns` or `node:dns/promises` | `cargo add --path node_modules/@tsonic/node-native --features dns` |
| `node:dgram` | `cargo add --path node_modules/@tsonic/node-native --features dgram` |
| `node:net` | `cargo add --path node_modules/@tsonic/node-native --features net` |
| `node:tls` | `cargo add --path node_modules/@tsonic/node-native --features tls` |
| `node:http` | `cargo add --path node_modules/@tsonic/node-native --features http` |
| `node:https` | `cargo add --path node_modules/@tsonic/node-native --features https` |
| `node:http2` | `cargo add --path node_modules/@tsonic/node-native --features http2` |
| `node:crypto` | `cargo add --path node_modules/@tsonic/node-native --features crypto` |
| `node:zlib` | `cargo add --path node_modules/@tsonic/node-native --features zlib` |
| `node:worker_threads` | `cargo add --path node_modules/@tsonic/node-native --features worker_threads` |
| `js:url`, or `URL` and `URLSearchParams` from `js:globals` | `cargo add --path node_modules/@tsonic/globals-native --features url` |
| `js:fetch`, or `fetch`, `Request`, `Response`, `Blob` and `File` from `js:globals` | `cargo add --path node_modules/@tsonic/globals-native --features fetch` |
| `js:websocket`, or `WebSocket` from `js:globals` | `cargo add --path node_modules/@tsonic/globals-native --features websocket` |
| `js:crypto`, or `crypto` from `js:globals` | `cargo add --path node_modules/@tsonic/globals-native --features crypto` |
| `js:intl` | `cargo add --path node_modules/@tsonic/globals-native --features intl` |
| `js:streams` for compression, or `CompressionStream` and `DecompressionStream` from `js:globals` | `cargo add --path node_modules/@tsonic/globals-native --features compression` |

Run `cargo fetch` after updating your dependencies. The reader reports
missing features for the operations that the program uses.

## Native dependencies

Install the system dependencies for the features you enable.

| Dependency | When you need it | Ubuntu 24.04 | macOS on Apple silicon |
| --- | --- | --- | --- |
| C compiler | Cargo builds C sources for features such as `http2`. | `build-essential` | Xcode Command Line Tools |
| OpenSSL 3 | The `tls` and `crypto` features and those that depend on them, including `net`, `http`, `https`, `http2`, `fetch` and `websocket`. | `libssl-dev` and `pkg-config` | `openssl@3` from Homebrew |
| CMake | The `dns` feature builds the bundled c-ares library. | `cmake` | `cmake` from Homebrew |
| ICU | Only at run time for `js:intl`. | `libicu74` or a newer ICU runtime | The system ICU library on macOS 27.3.1. If your system lacks the required symbols, install `icu4c` with Homebrew and add its `lib` directory to the library search path. |

To build OpenSSL from source, enable the `vendored` feature of the
`openssl` crate in your application’s `Cargo.toml`. Compression with
zlib, Brotli or Zstandard needs no extra system packages.

The `@tsonic/node-native` package includes the nghttp2 1.72.0 sources.
When you enable `http2`, Cargo builds them with the host C compiler.
If you work from a source checkout, run `npm run prepare:http2` in
the `node-native` repository before building that feature.
