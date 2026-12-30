# Tsonic Rust target

This backend emits Rust modules for a Cargo project you create. Your `Cargo.toml`
names the generated entry. Run `cargo build` separately to build the crate.

Use Rust 1.98.1 or later and edition 2024. The private npm package in this repository stages the compiler sources. Host packages distribute the command binary. Rust is one of the [four targets in Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use).
It supports unfilled storage, CPU vectors and pointers. It rejects GPU imports.

## Build an application

Follow the [host and toolchain setup](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/rust/build.md).
Start with a Cargo binary project and a `package.json` in the same
folder. Move the sample `src/main.rs` out of `src`. In `Cargo.toml`, set
the binary entry to the generated file.

```toml
[[bin]]
name = "app"
path = "out/rust/main.rs"
```

Install the command and add the runtime and platform crates from the installed packages.

```sh
npm install --save-dev tsonic @tsonic/rust
npx tsonic new rust
npm install @tsonic/common
cargo add --path node_modules/@tsonic/rust/runtime
cargo add --path node_modules/@tsonic/platform-rust
cargo add libc@0.2
cargo fetch
npx tsonic check rust
npx tsonic build rust
cargo run --release --bin app
```

The default Cargo panic strategy works. Imported crates require Cargo
and `rustdoc`. For standard library imports install `rust-src` or matching
`rust-docs-json` for your toolchain. See [libraries and crates](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/rust/libraries.md).

## Import a Rust value

For example, use this as `src/main.ts` with `"autoImport": ["lang:all"]`
in `tsonic.json`. The standard library reader resolves the enum member
at the expression where it is used.

```ts
import { Ordering } from "std::cmp";
export function main(): void { const x = Ordering.Less; }
```

For a public function in a local Rust file, import its explicit path,
such as `"./worker.rs"`. For a path dependency, expose the module from
the Cargo library and include the source file in the installed package.
A signature can use a privately imported standard type when the same
type is selected from its defining library. The reader preserves its
identity without exporting that name from the native module.

## Threads

Declare `@tsonic/common` as a direct dependency in `package.json`.
Import `spawn` and `pooled` from `common:threads`. Each accepts one
consuming job with transferable captures and result. A dedicated
thread returns its result or failure through one join. Leaving the
handle unjoined detaches the thread. A pooled job returns a task.

```ts
import { spawn } from "common:threads";

export function main(): void {
    const value: int32 = 41;
    const thread = spawn<int32>(() => value + 1);
    if (move(thread).join() !== 42) {
        throw new Error("wrong result");
    }
}
```

## Reference

- [Design](design/HLD.md)
- [Command, settings and installation](design/hld/07-command.md)
- [Shared specification coverage](design/coverage.md)
- [Decisions](docs/decisions.md)
- [Work](docs/work.md)
- [Measurements](design/measurements.md)
