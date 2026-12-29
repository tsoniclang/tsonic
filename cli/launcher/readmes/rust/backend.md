# Tsonic for Rust

The compiler requires glibc 2.39 or later on Linux x64. On Apple silicon the compiler targets macOS 11.0 and the Node launcher requires macOS 13.5 or later.
Cargo builds the runtime and provider crates from source. Check the requirements of the libraries linked into your application.

Install `tsonic` and `@tsonic/rust` with optional dependencies enabled.
Run `npx tsonic new rust` and follow the printed platform setup.
Run `npx tsonic build` to generate source, then `cargo build --release` to compile it.
