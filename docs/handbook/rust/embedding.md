---
title: "Call from the host"
description: "Use the exported symbol of a generated library from another Cargo project and handle a checked failure."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/03-ownership.md"]
---

## Find the function

Build the [postage library](first-library.md). Create a caller alongside
it and give both crates the [same runtime](build.md#3-connect-the-runtime).
Run these commands from the `postage` directory.

```sh
cargo new --bin ../caller
cd ../caller
cargo add --path ../postage
cargo add --path ../postage/node_modules/@tsonic/rust/runtime
```

The caller imports the crate as `library`. The `symbol` of `weigh` in
`../postage/out/rust/manifest.json` gives the path `library::weigh`.
The record is `library::types::Row`. Use the manifest when two modules
export functions with the same name. Their paths include a qualifier.

## Match the arguments

`Row::new(31)` sets the one field. The function reads `&input` and
returns another record of the same shape. `Label` is a second name for
`Row`. The getter `get_grams()` returns a reference to the field.

Replace `src/main.rs` in the caller with this program.

```rust
use postage as library;
use library::types::{Label, Row, Sink};
use tsonic_runtime::{Failure, Owned};

struct Value(i32);

impl Sink for Value {
    fn call_0(self: Box<Self>) -> Result<i32, Failure> { Ok(self.0) }
    fn end(self: Box<Self>) -> Result<(), Failure> { Ok(()) }
}

fn main() -> std::process::ExitCode {
    tsonic_runtime::start::run_task(async {
        let input = Row::new(31);
        let output: Label = library::weigh(&input);
        println!("{}", output.get_grams());
        println!("{}", library::quote(4).await?);
        match library::charge(u32::MAX) {
            Err(_) => println!("overflow"),
            Ok(_) => panic!("Expected an overflow"),
        }
        let sink: Box<dyn Sink> = Box::new(Value(42));
        println!("{}", library::consume(Owned::new(sink, |s| s.end()))?);
        Ok(())
    })
}
```

## Implement an interface

The library exports `consume`, which takes ownership of a `Sink`.
The manifest lists its method as `call_0`. Check the generated trait
for the receiver, result and cleanup signature. The Rust implementation
above consumes the box and returns its integer. The `end` method handles
release without a call. Supply that cleanup to `Owned::new` and give
the wrapper to `consume` once.

## Check the result

```sh
cargo run --release
```

The caller prints the weight and price. It handles the multiplication
overflow as an `Err` and prints the value from the Rust implementation.

```text
31
325
overflow
42
```

## Call a library with tasks

`run_task` drives the Tsonic loop and converts the outer result into an
exit code. Inside the loop, `library::quote(4).await?` waits for the
price and propagates failure. The synchronous `charge` needs only a
match on its result. Use `tsonic_runtime::start::finish` to drive one
future at the outer edge, or `tsonic_runtime::start::enter` for a
synchronous call that starts work. Keep the [input lifetimes and cleanup
rules](limits.md#return-a-value-or-a-failure) from the generated signature.
