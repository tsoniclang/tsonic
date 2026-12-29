# Tsonic for Rust on Linux x64

The compiler requires glibc 2.39 or later.
Cargo builds the provider crates from source. Check the glibc requirements of your executable and its linked libraries before deployment.

The `@tsonic/rust` package selects this native compiler automatically.
Install `tsonic` and `@tsonic/rust` together. Keep optional dependencies enabled.
