# 9. GPU support

The Rust target refuses imports of the GPU package at compile time. A selected external that requests device-site data or accepts a kernel gets `RUST_LINK` at its use, including when emitted directly through the library API. Use Mojo for GPU execution.
