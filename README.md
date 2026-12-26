# tsonic-rust

The backend of Tsonic for Rust. It emits Rust modules for a Cargo project you create. Your `Cargo.toml`
names the generated entry. Run `cargo build` separately to build the crate.

This repository contains the Rust design. Implementation is in progress.

- [Design](docs/design/HLD.md)
- [Command, settings and installation](docs/design/lld/07-command.md)
- [Shared specification coverage](docs/design/coverage.md)
- [Decisions](docs/decisions.md)
- [GPU plan](docs/design/lld/09-kernels.md)
- [Work](docs/work.md)
- [Libraries](docs/libraries.md)
- [Measurements](docs/design/measurements.md)
