# Waiting on a condition

`condition<T>(mutex: Mutex<T>): Condition<T>` from `common:threads`
creates a set of waiters for one mutex. The condition remembers the
identity of that mutex. The protected value holds the state to test.

| Method | Effect |
| --- | --- |
| `changed.wait(g)` | Register this waiter and release the lock as one operation. Reacquire the same lock before returning or propagating an error. |
| `changed.signal()` | Wake one current waiter if there is one. |
| `changed.signalAll()` | Wake all current waiters. |

## Wait until a result is ready

```ts
import { condition, scope } from "common:threads";
import { Mutex } from "lang:threads";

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
    const changed = condition<Result>(result);
    scope(group => {
        group.spawn(() => {
            using writer = result.lock();
            writer.value.total = 42;
            writer.value.ready = true;
            changed.signal();
        });
        using reader = result.lock();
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

Pass the live `using` binding directly. The parameter `mut<Guard<T>>`
requires exclusive access for the call. End any borrow into the protected
value before waiting. Read it again after waking. A guard for another
mutex fails before unlocking, even when both mutexes protect the same type.

Waiting blocks a thread. JavaScript reports `JS_PROVIDER` for a reached
condition operation. For asynchronous item delivery use a
[channel](channel.md).
