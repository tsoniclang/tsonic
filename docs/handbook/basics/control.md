# Control flow

## if

The condition is a `boolean`. The compiler follows what a test proves in each branch.

```ts run [size(null), size(3), size(100)] = [0, 1, 2]
export function size(n: int32 | null): int32 {
    if (n === null) return 0;
    else if (n < 10) return 1;
    else return 2;
}
```

`a ? b : c` chooses between two values. Both must have the type that is expected, and only the chosen one is evaluated.

A `switch` chooses by the value of a number or a text. Each case ends by itself, without `break`, and several cases can share a body. A `default` at the end is needed. The value of a case is a literal, a constant, or a calculation with them.

```ts run [answer(200), answer(204), answer(404), answer(500)] = ["done", "done", "nothing", "error"]
const notFound: int32 = 404;

export function answer(code: int32): string {
    switch (code) {
        case 200:
        case 204: return "done";
        case notFound: return "nothing";
        default: return "error";
    }
}
```

The value of the `switch` can be any expression. It is evaluated once.

```ts run [suffix(1), suffix(22), suffix(35)] = ["st", "nd", "th"]
export function suffix(n: int32): string {
    switch (n % 10) {
        case 1: return "st";
        case 2: return "nd";
        case 3: return "rd";
        default: return "th";
    }
}
```

A `switch` can also ask which member of a union a value is. See [Unions and narrowing](../types/unions.md#all-cases).

## while and for

```ts run example(10) = 55
export function example(limit: int32): int32 {
    let sum = 0;
    let n = limit;
    while (n > 0) {
        sum += n;
        n -= 1;
    }
    return sum;
}
```

```ts run example(10) = 25
export function example(limit: int32): int32 {
    let sum = 0;
    for (let n = 0; n < limit; n += 1) {
        if (n % 2 === 0) continue;
        sum += n;
    }
    return sum;
}
```

`do` runs the body first and asks after it. The names of the body are not visible in the test.

```ts run digits(0) = 1
export function digits(value: uint32): int32 {
    let left = value;
    let count = 0;
    do {
        left /= 10;
        count += 1;
    } while (left !== 0);
    return count;
}
```

`break` leaves the loop and `continue` goes on with the next round, in a `do` with its test. Both belong to the innermost loop, or to the loop with the label that they name.

```ts run firstRow() = 2
export function firstRow(): int32 {
    const table: int32[][] = [[1, 0], [0, 3], [4, 5]];
    let row = -1;
    rows: for (const cells of table) {
        row += 1;
        for (const cell of cells) if (cell === 0) continue rows;
        break;
    }
    return row;
}
```

## for...of

`for (const item of source)` goes through the values of an [array](../collections/arrays.md), a [list](../collections/lists.md), a [slice](../collections/slices.md), a [map or a set](../collections/maps.md), a [string](text.md), a [sequence](../concurrency/sequences.md) or a value of a class that implements [`Indexed`](../types/interfaces.md#indexed). `for await` goes through a [sequence that waits](../concurrency/async.md#values-that-arrive-one-after-another).

```ts run example() = 60
export function example(): int32 {
    let sum = 0;
    const row: int32[] = [10, 20, 30];
    for (const item of row) sum += item;
    return sum;
}
```

The item is always `const` and has no written type. A sequence gives the loop ownership of each item. A string gives each character as a `uint32`. For the other sources the loop borrows the elements for reading, and the source cannot change until the loop ends.

```ts fails LOAN02
export function example(row: mut<int32[]>): void {
    for (const item of row) {
        if (item === 0) row.pop();
    }
}
```

```errors
if (item === 0) row.pop();
                ^ LOAN02 This access conflicts with a loan that is still live.
```

The item can be a [pattern](variables.md#several-names-from-one-value) that gives names to its parts.

```ts run example() = 37
export function example(): int32 {
    const rows = [{ x: 1, y: 2 }, { x: 3, y: 7 }];
    let last = 0;
    for (const { x, y } of rows) last = x * 10 + y;
    return last;    // 37
}
```

A loop with an index can change the list, and can contain an `await`.

`i++` and `++i` are short for `i += 1`, and `--` for `-= 1`. They stand alone or in the head of a `for`, and have no value. There is no `for...in`.

## Loops and the compiler

What the compiler knows at the start of a loop must be true in every round, not only in the first. In this example `item` is empty in the second round.

```ts fails LOCAL01
class Item {
    n: int32;
    constructor(n: int32) { this.n = n; }
}

function store(item: owned<Item>): void {}

export function example(): void {
    const item = new Item(1);
    for (let i = 0; i < 2; i += 1) store(move(item));
}
```

```errors
for (let i = 0; i < 2; i += 1) store(move(item));
                                          ^ LOCAL01 This binding may be uninitialized or already consumed.
```

The same holds for a test before a loop. If the loop changes the variable, test it inside the loop.

## Statements that cannot be reached

A statement after a `return` or a `throw` is still checked, but never runs. A function whose last statement is a loop without an end does not need a `return`.

```ts run example(4) = 8
export function example(start: int32): int32 {
    let n = start;
    while (true) {
        n += 1;
        if (n % 8 === 0) return n;
    }
}
```

## Expressions as statements

A call, an assignment and an `await` can stand alone. The result of a call is dropped, and [cleaned up](../failure/cleanup.md) if necessary. A value that [must be finished](../failure/finish.md) cannot be dropped.

## Errors

`throw`, `try`, `catch` and `finally` are described in [Errors](../failure/errors-in-programs.md).
