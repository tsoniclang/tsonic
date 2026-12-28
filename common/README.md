# @tsonic/common

Shared Tsonic code used by the JavaScript, C#, Rust and Mojo targets.
It implements library behavior such as path handling, URL parsing and
failure reports. It calls the selected target through `platform:` for
operations that require the host.

The compiler and library packages bring in this dependency. Applications
use the public modules. The [contracts](contracts) describe the operations
that the platform packages supply.
