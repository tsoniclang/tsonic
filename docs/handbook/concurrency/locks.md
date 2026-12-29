---
title: "Mutex guards and condition variables"
description: "Use a guard to change a protected value. Use a condition variable to wait for a change."
spec: ["lld/09-concurrency.md", "lld/26-public-contracts.md"]
---

## Hold a lock for a calculation

Use `Mutex<T>` when a check and an update must happen together. `lock()`
waits for exclusive access. Its result is a `MutexGuard<T>`. Read the
protected value through `guard.value`. Bind the guard with `let` to change
the value.

```ts {file="seats.ts" call="remaining()" gives="2"}
import { Mutex } from "common:mutex";

function reserve(seats: Mutex<int32>, count: int32): void {
    let guard = seats.lock();
    if (count > 0 && count <= guard.value) {
        guard.value -= count;
    }
}

export function remaining(): int32 {
    const seats = new Mutex<int32>(5);
    reserve(seats, 3);
    reserve(seats, 4);
    const reader = seats.lock();
    return reader.value;
}
```

The first request takes three seats. The second sees only two. An
[atomic](atomic.md) load followed by a store would allow another caller
to reserve seats between the two steps.

## Give the guard a scope

The guard releases the lock when its owner ends, including on a return
or an error. A loan of the protected value cannot outlive the guard.
Copy out the data you need before another operation that takes this lock.
Keep guards on their thread and end them before `await` or `yield`.

```ts {file="balance.ts" call="balance()" gives="45"}
import { Mutex } from "common:mutex";

export function balance(): int32 {
    const account = new Mutex<int32>(40);
    {
        let entry = account.lock();
        entry.value += 5;
    }
    const reader = account.lock();
    return reader.value;
}
```

## Avoid taking a lock twice

A second attempt by the thread holding the lock throws. The first
guard still owns the lock. Pass a borrow of the protected data to a
helper that only needs the data. If two threads need several locks,
have them take the locks in the same order.

```ts {file="read.ts" call="nested()" throws="The lock is already held"}
import { Mutex } from "common:mutex";

export function nested(): int32 {
    const counter = new Mutex<int32>(4);
    const first = counter.lock();
    const second = counter.lock();
    return first.value + second.value;
}
```

## Wait for a change

On a target with shared threads, use a `Condvar` when work can continue
only after another thread changes the protected data. Test the condition
under the lock. While it is false, pass the guard to `wait`. This registers
the waiter and releases the lock in one operation. The call reacquires
that lock before it returns or throws.

```ts sketch
import { Mutex, Condvar } from "common:mutex";
import { scope } from "common:threads";

export function check(): void {
    const total = new Mutex<int32>(0);
    const changed = new Condvar();
    scope(group => {
        group.spawn(() => {
            let writer = total.lock();
            writer.value = 42;
            changed.notifyOne();
        });
        let reader = total.lock();
        while (reader.value === 0) {
            changed.wait(reader);
        }
        if (reader.value !== 42) { throw new Error("Wrong total"); }
    });
}
```

If the worker finishes first, the reader sees 42 and skips the wait.
`notifyOne()` wakes one current waiter. `notifyAll()` wakes all of them.
A notification has no stored value. Always test again after waking.

The first wait binds a condition variable to one mutex. A wait with a
different mutex throws. End every borrow of `reader.value` before the
wait because another thread can change that value while the lock is free.
