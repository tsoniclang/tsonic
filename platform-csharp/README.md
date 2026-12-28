# @tsonic/platform-csharp

This package supplies the `platform:` modules used by Tsonic's common
library on the C# target. Applications normally import the public library
that provides the feature they need.

The source uses .NET types and APIs directly. Some operating system calls
use the installed `service:` package. The C# compiler supplies operations
that depend on a closed program type, the executor or a resource lifetime.
The declarations and their rules are in `src/`. See [LLD.md](LLD.md) for
the contracts and the division of work.
