# @tsonic/platform-csharp

This package supplies the `platform:` modules used by Tsonic's common
library on the C# target. Applications normally import the public library
that provides the feature they need.

The source uses .NET types and APIs directly. Some operating system calls
use the installed `service:` package. The C# compiler supplies operations
that depend on a closed program type, the executor or a resource lifetime.
The declarations in `src/` carry their native contracts. See [LLD.md](design/LLD.md) for
the contracts and the division of work.

Applications use [`common:threads`](../../common/README.md#running-work-on-another-thread). The writer uses a new `System.Threading.Thread` for each dedicated start. Up to four background workers start on demand and share a queue. Thread slots remain live between jobs on the same worker. The common package owns its completion.

The source provider in [Threads.cs](src/native/Threads.cs) starts bounded jobs
with the runtime's managed thread entry. A scope joins every job in start
order before it returns. A condition waits on its original mutex and
reacquires the guard on every exit.
