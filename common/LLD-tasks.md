# Threads and pooled jobs

## One transfer per job

The public module is `common:threads`. These are its two ways to run
work, distinguished by who must wait for the result.

```ts
spawn<T extends Sendable>(job: owned<once<() => T> & Sendable>): Thread<T>
pooled<T extends Sendable>(job: owned<once<() => T> & Sendable>): Task<T>
Thread<T>.join(this: owned<Thread<T>>): T
```

Use `once` from `lang:ownership` and `Sendable` from `lang:capabilities`.
The result may be `void`. A Thread is a single owner with no copy or
public constructor. Acquiring it does not create an executor task.
Joining consumes the handle even on failure. A pooled job has only the
ordinary Task result and close paths.

Evaluate the expressions that make the request on the submitting
thread, in source order. Capture the completed request by ownership.
For example, first validate a file path and construct its open request,
then pass `() => runOpen(move(request))`. Do not capture the open file's
receiver or a caller loan. The body and captures, the zero-call
destruction path, the result and its release must meet the shared thread
and ownership rules of parts 3, 6, 9 and 14. A repeatable callable can
supply a consuming one. Never allow the reverse.

The checked provider takes one owned job. It may call it during or
after submission on a foreign thread. It accepts the native failure
boundary and cannot repeat or overlap the call. The runtime role and
the checked signature select the writer operation. Neither the module
name nor a same-named native file grants authority.

### Writer contract

| Checked runtime key | Binding | Required facts |
| --- | --- | --- |
| `thread.handle` | `Thread<T extends Sendable>` | External owner, platform release, transferable, no sharing, no public constructor. One type parameter. |
| `thread.spawn` | `spawn` | One result parameter and one owned consuming job. Returns that parameter's thread handle. A refused start raises synchronously. |
| `thread.join` | `Thread.join` | Owned receiver, no arguments. Return its type argument or raise the worker failure. Consume the receiver either way. |
| `task.spawn` | `pooled` | Same job and result parameter as dedicated start. Returns Task of that parameter. Start, delivery and close are fallible. |

The four external Thread declarations import `Unsafe` from
`lang:unsafe` and implement `Unsafe<Sendable>`. This is a platform
claim about the unique join right. A worker keeps its own independent
share until publication. Give no concurrent access claim. The class
declaration supplies the capability, and the runtime rules describe
the owner and its operations.

The selected `platform:threads` supplies the handle and its two dedicated
operations. `common:threads` re-exports those bindings unchanged and
declares the pool operation once. The Rust reaper uses that same
platform declaration directly. No platform imports common. JavaScript
has declarations for checking but no implementation. Check the selected
roles only at reached handoff. All three calls are independent of a
particular caller thread, fallible, non-reentrant and require no user
acknowledgement. Both job inputs are retained, accept native invocation
and have exactly the call facts `during`, `later` and `foreign`. Every
writer takes the nullary job from input zero. The checked result type
is the payload of the returned task or handle.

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
* The pool accepts a job into the existing queue. Preserve the
  `task.spawn` runtime provision, with a single consuming argument.
  Account for a pending producer on the submitting executor before
  suspension. Initiation, delivery and close may each fail. Closing
  detaches resumption. It retires an unstarted job once or leaves a
  running worker responsible for the late outcome. Delivery takes
  place on the owner. A thread join cannot be used to drive a Task.

## Providers

| Target | Dedicated start and join | Pooled submission |
| --- | --- | --- |
| Rust | One checked start using `std::thread::Builder` and one owned join handle. Dropping it detaches. | Existing Rust executor worker queue and result cell |
| C# | One new `System.Threading.Thread` per start with one completion owner. Wait for completion before taking its outcome. | Existing CLR worker pool and executor delivery |
| Mojo | Share the reviewed native thread-start boundary of the pool. Give a dedicated job its own completion owner and wait independently of the executor. | The existing Mojo loop pool and its typed publication to the owner |
| JavaScript | Refuse a reached cross-thread start or join. | Refuse a reached cross-thread job. |

Use a proved Mojo system primitive under signed row 27. If a primitive
is missing, use only the shared Rust service within its approved
boundary. It cannot invoke a Mojo closure from Rust. If neither can
establish the contract, refuse the operation until the missing
primitive is available. No JavaScript provider may pretend that a
microtask is a thread. Import alone must remain valid.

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
non-Sendable capture and JavaScript reachability. Distinguish a
discarded job from a refused native start in the evidence.
