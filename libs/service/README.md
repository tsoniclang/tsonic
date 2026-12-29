# Tsonic platform service

The Rust platform supplies the operations. C# and Mojo use the same
generated `@tsonic/service` package. Application authors import their
ordinary libraries.

## Common run

Prepare the Rust checkout with its matching shared compiler, JavaScript
bootstrap and built runtime. Use the library checkout for the same run.
With the locked Cargo dependencies cached, run

```sh
node service/build/build.mjs ../compilers/rust ../service-run
```

The destination must be new. The script builds the current system only.
It writes `result.json` after packing the readers and checking the
native artifacts. Use its `producer` and `platform` directories for Rust.
Install the entire `service` directory as `node_modules/@tsonic/service`
for both C# and Mojo. Keep the source declarations, settings and native
libraries together. Release staging requires Linux and macOS artifacts.
