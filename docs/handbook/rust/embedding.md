---
title: "Call from the host"
description: "Use a generated Rust library from a Cargo project. Match integer widths, loans and failure results."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/03-ownership.md"]
---

## Find the function

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | Run `cargo build` in your project. |

Build the [postage library](first-library.md). In `out/rust/manifest.json` find `charge` in `exports`. Use its path in Rust with the library crate named in the Cargo manifest. Keep the Cargo library path pointed at the generated `lib.rs`. The manifest also tells you whether a call can fail or return a task.

## Match the arguments

The postage function takes a `u32` count and produces a `u32` amount in cents. Supply `4u32` for four boxes. The calculation uses checked arithmetic. Handle the error arm of the result before using the amount.

A reference for reading does not allow a write. Supply an exclusive mutable reference where the function requires a mutable loan. Keep the source of a returned reference alive for its lifetime. For an owned input, hand over the value. See [native files](libraries.md) for passing arguments in the other direction.

## Check the result

For four boxes the calculation is four times 75 plus 25, or 325 cents. Exercise the error path with an overflowing count. Use the [failure result](limits.md#return-a-value-or-a-failure) to report it to the caller. A panic in a crate is a separate failure of the process.
