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
npm install @tsonic/globals-rust @tsonic/node-rust @tsonic/json
cargo add --path node_modules/@tsonic/globals-rust
cargo add --path node_modules/@tsonic/node-rust
cargo add --path node_modules/@tsonic/json
cargo fetch
```

The application and its crates must use the same runtime from
`node_modules/@tsonic/rust/runtime`. Keep the [runtime dependency](build.md#3-connect-the-runtime)
and `Cargo.lock` in sync when you change installed versions.

## Use globals and Node modules

The `js:` and `node:` names stay the same in Tsonic source. Each
installed package supplies the implementations for this target.
Put this program in `src/main.ts`.

```ts sketch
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
| `node:dns` or `node:dns/promises` | `cargo add --path node_modules/@tsonic/node-rust --features dns` |
| `node:dgram` | `cargo add --path node_modules/@tsonic/node-rust --features dgram` |
| `node:net` | `cargo add --path node_modules/@tsonic/node-rust --features net` |
| `node:tls` | `cargo add --path node_modules/@tsonic/node-rust --features tls` |
| `node:http` | `cargo add --path node_modules/@tsonic/node-rust --features http` |
| `node:https` | `cargo add --path node_modules/@tsonic/node-rust --features https` |
| `node:http2` | `cargo add --path node_modules/@tsonic/node-rust --features http2` |
| `node:crypto` | `cargo add --path node_modules/@tsonic/node-rust --features crypto` |
| `node:zlib` | `cargo add --path node_modules/@tsonic/node-rust --features zlib` |
| `node:worker_threads` | `cargo add --path node_modules/@tsonic/node-rust --features worker_threads` |
| `js:fetch` | `cargo add --path node_modules/@tsonic/globals-rust --features fetch` |
| `js:websocket` | `cargo add --path node_modules/@tsonic/globals-rust --features websocket` |
| `js:crypto` | `cargo add --path node_modules/@tsonic/globals-rust --features crypto` |
| `js:intl` | `cargo add --path node_modules/@tsonic/globals-rust --features intl` |
| `js:streams` for compression | `cargo add --path node_modules/@tsonic/globals-rust --features compression` |

Run `cargo fetch` after updating your dependencies. The reader reports
missing features for the operations that the program uses.

For OpenSSL, make the development headers and libraries visible to Cargo.
HTTP/2 sessions require nghttp2 1.69 or later on the build host and the
machine running the program. On Linux the linker uses `libnghttp2.so.14`.
On macOS it uses `-lnghttp2`. Install arm64 dependencies for an arm64
build. For a nonstandard installation, check the library search paths
for both compilation and execution.

node_modules/@tsonic/globals-rust --features fetch` |
| `js:websocket` | `cargo add --path node_modules/@tsonic/globals-rust --features websocket` |
| `js:crypto` | `cargo add --path node_modules/@tsonic/globals-rust --features crypto` |
| `js:intl` | `cargo add --path node_modules/@tsonic/globals-rust --features intl` |
| `js:streams` for compression | `cargo add --path node_modules/@tsonic/globals-rust --features compression` |
