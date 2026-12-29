# Threads and pooled jobs

## One transfer per job

The public module is `common:threads`. These are its two ways to run
work, distinguished by who must wait for the result.

```ts
import { spawn, pooled } from "common:threads";

export async function work(): Task<int32> {
    const job = spawn<int32>(() => 6);
    const value = move(job).join();
    return await pooled<int32>(() => value * 7);
}
```

Use `once` from `lang:ownership` and `Send` from `lang:capabilities`.
The result may be `void`. A Thread owns the only join right. Acquiring it does not create an executor task.
Joining consumes the handle even on failure. A pooled job has only the
ordinary Task result and close paths.

Evaluate the expressions that make the request on the submitting
thread, in source order. Capture the completed request by ownership.
For example, first validate a file path and construct its open request,
then pass `move(() => runOpen(move(request)))`. Do not capture the open file's
receiver or a caller loan. The body and captures, the zero-call
destruction path, the result and its release must meet the shared thread
and ownership rules of ownership, closures, concurrency and external calls. A repeatable callable can
supply a consuming one. Never allow the reverse.

### Writer contract

The common class Thread stores a native Handle and a consuming function
that extracts the result once. Both spawn and pooled create a pair of
jobs. One runs the work. The other returns its result or throws its
failure. An Arc around a Mutex keeps the completion alive on both sides.
The void overload stores no payload.

| platform:threads binding | Effect |
| --- | --- |
| `start(job)` | Transfer one consuming void job and return a Handle. |
| `move(handle).join()` | Consume the handle and wait for the dedicated worker to finish. |
| `submit(job)` | Transfer one consuming void job to a pool. Return after acceptance. |

The two handoffs accept an owned `once<() => void> & Send` for execution
on a different thread with a fresh executor. The platform knows neither
the result type nor the suspended caller. Common owns the result and its
cleanup. A rejected handoff releases the job without running it.

## Start, completion and release

* A successful dedicated start gives one fresh OS thread a job. The
  submitter gets the sole right to its outcome. The worker executes
  the job once, takes responsibility for any remaining captures and
  completes cleanup before publishing the result or the original
  failure. A successful void job still has a completion.
* A join waits for that completion and consumes the outcome once. It
  propagates the worker failure with its details. Dropping the handle
  does not wait or cancel. The last owner of an unclaimed outcome ends
  it exactly once, even if the handle disappeared before publication.
  The worker retains its own state until its last use. No destructor
  or user callback runs under the publication lock.
* A refused start transfers no job to a worker. The failing operation
  releases the job, captures and reserved state once before returning
  the error. Never retry a job that may have started.
* For pooled work the caller registers a ticket before submit. The
  worker posts the ticket in finally. The caller resumes on its own
  executor and takes the completion. Closing a task detaches its
  registration. A worker that already owns the job finishes it. When
  nobody takes the result, the last owner releases it.

## Providers

| Target | Dedicated start and join | Pooled submission |
| --- | --- | --- |
| Rust | One checked start using `std::thread::Builder` and one owned join handle. Dropping it detaches. | Rust worker queue with common completion |
| C# | One new `System.Threading.Thread` per start with one completion owner. Wait for completion before taking its outcome. | Package workers keep their slots until thread exit |
| Mojo | Share the reviewed native thread-start boundary of the pool. Give a dedicated job its own completion owner and wait independently of the executor. | Mojo worker queue with common completion |
| JavaScript | Refuse a reached cross-thread start or join. | Refuse a reached cross-thread job. |

A JavaScript microtask runs on the same thread. Importing the declarations
is valid, but a reachable cross-thread operation is unsupported.

On JavaScript, select `executor/loop.js.ts` at the host scheduling boundary.
Keep the common launch, frame, subscription and timer bodies. They call the
same owner operations as on the blocking targets. The Node loop supplies
turns and notifications, so no blocking broker or second event loop is
loaded. Follow the [JavaScript slot rules](../../platform/js/design/LLD.md#scoped-work-conditions-and-storage)
and the [pending frame contract](../../../compilers/shared/design/hld/writers.md#pending-frames).

For an abandoned Rust child the last owner submits a dedicated reaper
for the pid and relinquishes the handle. It must reap synchronously
if the system refuses to start the thread. No executor or pool is
required here. The platform must not depend back on common. Use the
same start binding as the public operation.

## Call sites

The following 40 submissions use `pooled`. The existing request
builders, validation, suspension points and handling of closed callers
retain their order.

| Module | Count | Submitting functions |
| --- | ---: | --- |
| fs/tasks | 25 | statNumbersTask, statOptionalTask, readBytesTask, readTextTask, writeBytesTask, writeTextTask, cpNative, copyContentsTask, makeFolderTask, makeTemporaryTask, listFolderTask, renameEntryTask, makeLinkTask, removeFileTask, removeEntryTask, accessPathTask, changeModeTask, changeOwnerTask, changeTimesTask, makeHardLinkTask, readLinkTask, removeFolderTask, truncateFileTask, fileSystemNumbersTask, directoryTask |
| fs/handle | 7 | openTask, readAsync, writeAsync, statAsync, truncateAsync, syncAsync, closeAsync |
| compression/codec | 2 | task, step |
| network/address | 2 | lookup, service |
| stream/port | 3 | opening, reading, writePort |
| gpu/completion | 1 | observe |

In fs/handle keep openRequest, both endpoint reads for stat and sync
and the close lease construction ahead of the arrow. Make the lease
only in the nonempty arm. Read and write ranges, stream write order,
resolver inputs and GPU claims likewise stay on the caller.

The shared contract exercises the three pooled submissions for an
owned byte result, void consumption and a worker error. Exercise a
dedicated result, void and failure, loss of a join right, and the
release of a captured owner on a zero-call path. Also check a rejected
non-Send capture and JavaScript reachability. Distinguish a
discarded job from a refused native start in the evidence.
