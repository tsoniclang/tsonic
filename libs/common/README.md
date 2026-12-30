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
splits the 64-bit words into high and low halves. See [the hash contract](design/LLD-crypto.md#2-hash-state).

## Working with common:threads

* [Keep state in a slot](docs/slot.md) for a process, a thread or an executor.
* [Send items through a bounded channel](docs/channel.md) between tasks or workers.
* [Borrow data in scoped threads](docs/scope.md) and join every job before returning.
* [Wait on a condition](docs/wait.md) until a protected value meets a test.

## Running work on another thread

On Rust, C# or Mojo, `spawn` and `pooled` each take one job
that can run at most once. Its captured owners and its result must be
safe to send to another thread.

```ts
import { spawn, pooled } from "common:threads";

export async function main(): Task<void> {
    const thread = spawn<int32>(() => 21);
    const first = move(thread).join();
    const sum = await pooled<int32>(() => first + 21);
    if (sum !== 42) {
        throw new Error("thread result");
    }
}
```

`spawn` starts a new thread. Joining consumes the handle and reports
the result or failure. Dropping the handle lets the worker finish and
release the result. `pooled` submits to a worker pool and returns a Task.
JavaScript accepts the import and refuses a reached handoff. See the
[writer contract](design/LLD-tasks.md#writer-contract).
