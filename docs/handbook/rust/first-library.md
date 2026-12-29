---
title: "Export a function"
description: "Select a function for a Rust caller and find its public name in the build manifest."
spec: ["../../cli/command/design/21-command.md", "LANGUAGE.md", "BOUNDARIES.md"]
---

## Write an exported function

Create a folder called `postage`. Follow [the build setup](build.md) there
with one change. Create a library crate instead of a binary crate.

```sh
cargo init --lib --name postage
```

Move the sample `src/lib.rs` outside `src`. Keep edition 2024 and
add the following table to `Cargo.toml`.

```toml
[lib]
path = "out/rust/lib.rs"
```

Install Tsonic and its backend in the package root.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/rust
cargo add --path node_modules/@tsonic/rust/runtime
cargo fetch
```

Create `src/main.ts`. Postage costs 75 cents per box plus a single
25-cent handling fee. A total outside the range of `uint32` is an error.

The library also returns a record and consumes an implementation
of the `Sink` interface.

```ts {file="main.ts" target="rust" result="compiles"}
import { add, multiply } from "common:checked";

export function charge(boxes: uint32): uint32 {
    return add(multiply(boxes, 75), 25);
}

export async function quote(boxes: uint32): Task<uint32> {
    return charge(boxes);
}

export type Row = { grams: uint32 };
export type Label = Row;

export function weigh(row: Row): Label {
    return { grams: row.grams };
}

export interface Sink {
    take(this: owned<this>): int32;
}

export function consume(sink: owned<Sink>): int32 {
    return move(sink).take();
}
```

## Select the function

Save these settings as `tsonic.json`. A Tsonic `export` lets other
Tsonic files import each declaration. The `exports` setting selects
functions for calls from Rust. Use a path relative to the package root. Do not
set `main` in a library.

```json
{
    "name": "postage",
    "targets": {
        "rust": {
            "exports": {
                "src/main.ts": ["charge", "quote", "weigh", "consume"]
            }
        }
    }
}
```

## Build the library

```sh
npx tsonic check
npx tsonic build
cargo build --release
```

Open `out/rust/manifest.json`. For a library `start` names `lib.rs`.
Under `exports`, find `charge` and `quote`. Each `symbol` is the
function name you can use from another crate. Both can fail. Only
`quote` has `waits` set to `true`.

The `types` table gives `Row` with the alias `Label` and the interface
`Sink`. Next, [call these functions from Rust](embedding.md).
