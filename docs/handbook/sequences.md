# Sequences

A function with `function*` produces values one at a time. Its result is a `Sequence`.

```ts run [...count(3)] = [0, 1, 2]
import { Sequence } from "tsonic/resources";

export function* count(limit: owned<uint32>): Sequence<uint32> {
    for (let i: uint32 = 0; i < limit; i += 1) yield i;
}
```

The function runs up to a `yield`, hands over the value and stops there until the next value is asked for. A call alone runs nothing.

## Reading one

At the moment, a sequence can be read only from outside, by the platform. In JavaScript it is an iterator.

```js
for (const n of library.count(3)) console.log(n);
```

A loop with `for...of` in Tsonic is planned. Until then, code in Tsonic that needs to step through something uses a class with a method such as `next`.

## Parameters are owned

The function runs after the call has returned. So it cannot borrow from its caller.

```ts fails SUSPEND01
import { Sequence } from "tsonic/resources";

class Range {
    readonly end: uint32;
    constructor(end: uint32) { this.end = end; }
}

export function* count(range: Range): Sequence<uint32> {
    for (let i: uint32 = 0; i < range.end; i += 1) yield i;
}
```

```errors
export function* count(range: Range): Sequence<uint32> {
                       ^ SUSPEND01 Check the suspended function's result type and input ownership.
```

With `range: owned<Range>` it is correct. The values are owned too: a sequence cannot yield a borrow.

## Stopping early

If the reader stops, the function ends at the `yield` where it waits. Its objects are cleaned up and its `finally` blocks run. These blocks cannot `yield` again.

```ts fails CLOSE01
import { Sequence } from "tsonic/resources";

export function* broken(): Sequence<int32> {
    try {
        yield 1;
    } finally {
        yield 2;
    }
}
```

```errors
yield 2;
^ CLOSE01 Cleanup reached while closing a sequence cannot suspend again.
```

## Restrictions

- Nothing borrowed and no lock can be used after a `yield` if it was made before.
- `yield` has no result. The reader cannot send values in.
- `yield*` does not exist.
- Methods and arrow functions cannot be sequences.
- A value that [must be finished](finish.md) cannot be alive at a `yield`.
