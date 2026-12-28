# @tsonic/common

Shared Tsonic code used by the JavaScript, C#, Rust and Mojo targets.
It implements library behavior such as path handling, URL parsing and
failure reports. It calls the selected target through `platform:` for
operations that require the host.

The compiler and library packages bring in this dependency. Applications
use the public modules. The [contracts](contracts) describe the operations
that the platform packages supply.

## Hashing

On JavaScript, a complete message uses Node. Incremental hashing keeps
the chaining state and a partial block in Tsonic so a worker can continue
a transferred state. Each update reuses one schedule for consecutive
complete blocks. For SHA-384 and SHA-512, only the compression loop
splits the 64-bit words into high and low halves. See [the hash contract](LLD-crypto.md#2-hash-state).
