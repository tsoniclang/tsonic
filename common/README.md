# @tsonic/common

Shared Tsonic code used by the JavaScript, C#, Rust and Mojo targets.
It implements library behavior such as path handling, URL parsing and
failure reports. It calls the selected target through `platform:` for
operations that require the host.

The compiler and library packages bring in this dependency. Applications
use the public modules. The [contracts](contracts) describe the operations
that the platform packages supply.

## Running work on another thread

Use `common:threads` on Rust, C# or Mojo. Both operations take one job
that can run at most once. Its captured owners and its result must be
safe to send to another thread.

```ts
import { spawn, pooled } from "common:threads";

export async function main(): Task<void> {
    const thread = spawn<int32>(() => 21);
    const first = thread.join();
    const sum = await pooled<int32>(() => first + 21);
    if (sum !== 42) throw new Error("thread result");
}
```

`spawn` starts a new thread. Joining consumes the handle and reports
the result or failure. Dropping the handle lets the worker finish and
release the result. `pooled` uses an executor worker and returns a Task.
JavaScript accepts the import and refuses a reached handoff. See the
[writer contract](LLD-tasks.md#writer-contract).
