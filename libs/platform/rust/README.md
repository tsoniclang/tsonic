# @tsonic/platform-rust

This package supplies `platform:` operations for the Rust target.
It connects shared Tsonic code to Rust's standard library, the operating
system and the compiler runtime. For example, the file operations
observe an open file through a lease that keeps the file alive.

Applications use public modules such as `node:fs`. The [design](design/LLD.md)
describes the host calls, their ownership rules and platform differences.

Applications use [`common:threads`](../../common/README.md#running-work-on-another-thread). The writer uses Rust's thread builder for each dedicated start. A pooled job runs on the executor worker pool.
