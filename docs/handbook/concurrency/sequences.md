# Sequences

A function with `function*` produces values one at a time. Its result is a `Sequence`.

```ts run [...count(3)] = [0, 1, 2]
export function* count(limit: owned<uint32>): Sequence<uint32> {
    for (let i: uint32 = 0; i < limit; i += 1) yield i;
}
```

The function runs up to a `yield`, hands over the value and stops there until the next value is asked for. A call alone runs nothing.

## Reading one

`for...of` asks for one value after the other.

```ts run example() = 3
function* count(limit: owned<uint32>): Sequence<uint32> {
    for (let i: uint32 = 0; i < limit; i += 1) yield i;
}

export function example(): uint32 {
    let sum: uint32 = 0;
    for (const n of count(3)) sum += n;
    return sum;
}
```

The loop owns the sequence and each item. A sequence with a name has to be moved into the loop: `for (const n of move(numbers))`. After a `break`, a `return` or a `throw` in the loop, the sequence is closed.

`yield*` passes on all values of another sequence.

```ts run [...both()] = [1, 2, 2]
function* pair(first: owned<int32>): Sequence<int32> {
    yield first;
    yield 2;
}

export function* both(): Sequence<int32> {
    yield* pair(1);
    yield 2;
}
```

Outside of Tsonic, a sequence is what the platform has for this. In JavaScript it is an iterator.

## Parameters are owned

The function runs after the call has returned. So it cannot borrow from its caller.

```ts fails SUSPEND01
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
                       ^ SUSPEND01 The result or an input does not fit a function that waits or yields. A generator runs after its call, so it cannot borrow an input. Write owned<T> for it.
```

With `range: owned<Range>` it is correct. A text needs it too:

```ts run [...lines("a", 2)] = ["a1", "a2"]
export function* lines(name: owned<string>, count: owned<uint32>): Sequence<string> {
    for (let i: uint32 = 1; i <= count; i += 1) yield `${name}${i}`;
}
```

The values are owned as well: a sequence cannot yield a borrow.

## Stopping early

If the reader stops, the function ends at the `yield` where it waits. Its objects are cleaned up and its `finally` blocks run. These blocks cannot `yield` again.

```ts fails CLOSE01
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

- A `yield` follows the same [rules for borrows](async.md#borrows-end-before-await) as an `await`. A lock cannot cross it.
- `yield` has no result. The reader cannot send values in.
- A method can be a sequence if it owns its object: `*items(this: owned<Bag>): Sequence<int32>`. An arrow function cannot.
- A function that waits between its values is an [async function](async.md#values-that-arrive-one-after-another).
- A value that [must be finished](../failure/finish.md) cannot be alive at a `yield`.
