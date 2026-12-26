---
title: "Export a function"
description: "Select a function for a Rust caller and find its public name in the build manifest."
spec: ["lld/21-command.md", "lld/13-modules.md", "BOUNDARIES.md"]
---

## Write an exported function

Create a folder called `postage`. Follow [the build setup](build.md) there
with one change. Create a library crate instead of a binary crate.

```sh
cargo init --lib --name postage
```

Move the sample `src/lib.rs` outside `src`. Keep edition 2024 and
add the following tables to `Cargo.toml`.

```toml
[lib]
path = "out/rust/lib.rs"

[profile.release]
panic = "abort"
```

Install Tsonic and its backend in the package root.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/rust
cargo add --path node_modules/@tsonic/rust/runtime
cargo fetch
```

Create `src/postage.ts`. Postage costs 75 cents per box plus a single
25-cent handling fee. A total outside the range of `uint32` is an error.

```ts sketch
export function charge(boxes: uint32): uint32 {
    return checked(boxes * 75 + 25);
}
```

## Select the function

Save these settings as `tsonic.json`. A Tsonic `export` lets other
Tsonic files import `charge`. The `exports` setting also makes it
callable from Rust. Use a path relative to the package root. Do not
set `main` in a library.

```json
{
    "name": "postage",
    "targets": {
        "rust": {
            "exports": { "src/postage.ts": ["charge"] }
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
Find the `symbol` of `charge` in `exports`.
The function can fail and completes synchronously, so `fails` is
`true` and `waits` is `false`. Next, [call it from Rust](embedding.md).
