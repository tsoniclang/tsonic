# Scoped threads

`scope(body: (s: Group) => void): void` from `common:threads` calls
the synchronous body once. Inside it, `s.spawn(job)` starts a worker
with an `owned<() => void>` job and returns `void`. The group joins all
started workers before `scope` returns or reports a failure.

## Change two parts of an array

```ts
import { scope } from "common:threads";

function clear(part: mut<Slice<int32>>): void {
    for (let i: uint32 = 0; i < part.count; i += 1) {
        part[i] = 0;
    }
}

export function main(): void {
    let data: int32[] = [8, 6, 4, 2];
    let [left, right]: mut<Slice<int32>> = data.split(2);
    scope(group => {
        group.spawn(() => clear(left));
        clear(right);
    });
    for (const value of data) {
        if (value !== 0) throw new Error("Unfinished work");
    }
}
```

The worker borrows `left` exclusively. The caller can write `right`
because `split` proves the two parts disjoint. The whole array is
available again after the join.

## What a job can use

Use the group only as the receiver of `spawn` in its own body. You
cannot pass it on, store it, capture it or keep it across `await`.
A nested `scope` has its own group.

A borrowed read needs a `Shareable` referent. An exclusive borrow or
an owned transfer needs `Sendable` data. A plain arrow can borrow.
Use `move(() => ...)` to transfer owned captures. Keep borrowed storage
alive until the join. A local destroyed on exit from the body ends too
early. Even if a worker has already finished, the caller cannot give a
second worker the same exclusive borrow before the join.

## Failure

A failed start reports at `spawn`. The group still joins earlier
workers. If several workers fail, the first failure in launch order
wins, even if another worker finishes first. This failure replaces
a pending body failure. If no worker fails, a body failure propagates
after the join.

Use a target with shared threads. JavaScript reports `JS_PROVIDER`
when the program reaches `scope`.
