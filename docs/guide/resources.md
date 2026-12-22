# Resources and suspension

[Compiler guide](../README.md) / Write Tsonic

A function can return successfully, throw, leave a loop or suspend. The compiler tracks which owners are still live at each exit. The same accounting applies when only part of an expression has run.

## Automatic release

```ts
class Session {
    stats: mut<Stats>;
    constructor(stats: mut<Stats>) { this.stats = stats; }

    @drop
    release(this: mut<Session>): void {
        this.stats.completed += 1;
    }
}
```

The hook runs on a complete value before its remaining fields are released. It receives exclusive access and cannot let an error escape, suspend, transfer the receiver or trigger its own release by replacing the whole receiver. The compiler calls the hook.

| Event | Responsibility |
| --- | --- |
| Leave a scope | Release live named owners in reverse binding order, including on early exits. |
| Finish an expression | Release remaining temporaries in reverse acquisition order. |
| Assign a replacement | Release the previous initialized value before installing the replacement. |
| Transfer a value | The recipient takes responsibility. The moved source has no second release. |
| Fail during construction | Account for the fields already installed. A partial object does not receive the whole-object hook. |

### When the next argument fails

In [Session](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/session.ts) the caller creates an owner, then evaluates this call.

```ts
if (enabled) finish(move(session), frames / channels);
```

1. If disabled, the original owner reaches scope exit.
2. If enabled, evaluating the first argument prepares the transfer. A zero divisor in the next argument prevents call entry. The pending owner still needs cleanup.
3. If both arguments succeed, `finish` receives the owner and updates the sample count. Its exit releases the session.

This example separates evaluating a move from delivering the completed argument list. The exceptional paths still require independent runtime verification.

## Explicit completion

Some resources have no acceptable automatic outcome. A class can mark one or more consuming methods `@finish`. Each takes only an owned receiver, returns `void` and cannot suspend. A mandatory owner must be transferred onward or completed on every reachable exit. A finish endpoint consumes the receiver on entry even if the operation later fails.

```ts
// Given Transaction with @finish commit and rollback methods
function save(tx: owned<Transaction>, accept: boolean): void {
    if (accept) move(tx).commit();
    else move(tx).rollback();
}
```

A type with mandatory completion cannot also declare automatic `@drop` cleanup. A regular owning method must still discharge the obligation. [Complete declaration and failure rules](../../spec/current/RESOURCES.md#when-no-default-outcome-exists)

## Failure and protected control flow

Throw an owned `Error`. Use `try` with `catch`, `finally` or both. A catch binding owns the error. A handler sees failures in its protected body. Cleanup runs while control leaves inner scopes. A normally completing finalizer resumes the pending exit. A replacement return or failure must account for any pending owned result.

```ts
import { Atomic, Shared } from "tsonic/resources";

function reserve(current: owned<Shared<Atomic<int32>>>, reset: boolean): Shared<Atomic<int32>> {
    try {
        return move(current);
    } finally {
        if (reset) return new Shared<Atomic<int32>>(new Atomic<int32>(0));
    }
}
```

With `reset` true, a fresh handle wins and the pending handle must be released. Otherwise the original handle reaches the caller. [Reservation source](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/reservation.ts)

## Shared ownership

Import `Shared`, `Weak`, `Atomic` and `Mutex` from `"tsonic/resources"`.

| Operation | Meaning |
| --- | --- |
| `new Shared<T>(value)` | Establish a strong owner of an independently storable, automatically releasable payload. |
| `copy(handle)` or `move(handle)` | Retain another strong owner or transfer the existing one. |
| `handle.value` | Borrow the payload for reading. |
| `handle.weak()` and `weak.upgrade()` | Create a weak handle, then try to acquire a strong owner. Upgrade yields absence after the last strong release. |
| `counter.load()` and `counter.store(n)` | Perform atomic operations on a supported scalar cell. |
| `using guard = account.lock()` | Hold exclusive access to the payload via `guard.value` for the guard's scope. |

```ts
import { Weak, Atomic } from "tsonic/resources";

function read(source: Weak<Atomic<int32>>): int32 | null {
    const current = source.upgrade();
    if (current === null) return null;
    return current.value.load();
}
```

The last strong release ends upgrades and cleans up the payload once. Weak links can break ownership cycles. A lock cannot be reacquired by the same owner while held. A guard cannot escape its scope. See [Meter](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/meter.ts) and [Account](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/account.ts).

A worker build uses one shared 64-bit count for transferable handles.
The last release reaches zero before cleanup. An upgrade racing with
that release either obtains a live owner or returns `null`. Use the
[worker guide](javascript.md#dedicated-workers) before posting any handle.

### Thread capabilities

`Sendable` concerns moving responsibility across threads. `Shareable` concerns concurrent access through a shared reference. A record depends on the capabilities of its components. A scoped loan must still have a valid backing and join within its grant. These capabilities do not create threads.

The Node [worker profile](javascript.md#dedicated-workers) supports a specific set of mutex layouts. Compiler acceptance alone cannot guarantee a target representation.

## Tasks and sequences

```ts
import { Task, Sequence } from "tsonic/resources";

async function sample(value: owned<int32>): Task<int32> {
    return value;
}

export async function offset(value: owned<int32>, delta: owned<int32>): Task<int32> {
    const initial = await sample(value);
    return initial + delta;
}

export function* range(limit: owned<uint32>): Sequence<uint32> {
    for (let i: uint32 = 0; i < limit; i += 1) {
        yield i;
    }
}
```

An async body starts immediately and can complete or reach an `await`. A generator begins on first advance. Each `yield` transfers an item and records where to resume. Deferred storage must be safe for abandonment. Generator inputs must be owned and independently storable. A task may borrow synchronously in its prefix. Live loans and guards cannot cross a suspension. Results and items must be owned.

[Series source](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/series.ts) · [Consuming deferred work from Node](javascript.md#closures-tasks-and-sequences) · [Next · Frontend API →](frontend.md)
