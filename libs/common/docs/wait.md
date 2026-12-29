# Waiting on a condition

`new Condvar()` from `common:mutex` creates an empty set of waiters.
The first wait records the identity of its mutex. The protected value
holds the state to test.

| Method | Effect |
| --- | --- |
| `changed.wait(g)` | Register this waiter and release the lock as one operation. Reacquire the same lock before returning or propagating an error. |
| `changed.notifyOne()` | Wake one current waiter if there is one. |
| `changed.notifyAll()` | Wake all current waiters. |

## Wait until a result is ready

```ts
import { scope } from "common:threads";
import { Mutex, Condvar } from "common:mutex";

class Result {
    ready: boolean;
    total: int32;
    constructor() {
        this.ready = false;
        this.total = 0;
    }
}

export function main(): void {
    const result = new Mutex<Result>(new Result());
    const changed = new Condvar();
    scope(group => {
        group.spawn(() => {
            let writer = result.lock();
            writer.value.total = 42;
            writer.value.ready = true;
            changed.notifyOne();
        });
        let reader = result.lock();
        while (!reader.value.ready) changed.wait(reader);
        if (reader.value.total !== 42) throw new Error("Wrong result");
    });
}
```

The loop tests the state under the lock, including before the first
wait. Signals are never saved. A wake can happen without the predicate
being true. Another worker may also change the state before this
waiter gets the lock back.

## Guard requirements

Pass the live guard directly. The parameter `mut<MutexGuard<T>>`
requires exclusive access for the call. End any borrow into the protected
value before waiting. Read it again after waking. A guard for another
mutex fails before unlocking, even when both mutexes protect the same type.

Waiting blocks a thread. On JavaScript, waiting throws because no other thread can notify
the waiter. The guard still holds its lock. For asynchronous item delivery use a
[channel](channel.md).
