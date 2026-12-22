# Storing a borrow

A class can hold a place that belongs to something else. The field has the type `borrow<T>` or `mut<T>`.

```ts run example() = 25
import { FixedArray } from "tsonic/collections";

class Counter {
    slot: mut<int32>;
    constructor(slot: mut<int32>) { this.slot = slot; }

    add(this: mut<Counter>, n: int32): void { this.slot += n; }
}

export function example(): int32 {
    let row = new FixedArray<int32, 3>(10, 20, 30);
    let middle = new Counter(row[1]);
    middle.add(5);
    return row[1];            // 25
}
```

`this.slot += n` changes the element of `row`. The field stands for that place for as long as the object exists. It cannot be set to another place later.

Such an object is called a view. Typical views are an iterator over a list, an editor for a part of a document, or a session that reports to a common log.

## Several borrows

If the constructor has several parameters, the field says which one it comes from.

```ts run example() = 9
class Span {
    readonly low: borrow<int32, low>;
    readonly high: borrow<int32, high>;
    constructor(low: int32, high: int32) { this.low = low; this.high = high; }

    length(): int32 { return this.high - this.low; }
}

export function example(): int32 {
    const a = 1;
    const b = 10;
    return new Span(a, b).length();
}
```

## A view cannot stay longer than its source

```ts fails LOAN02
class Reader {
    readonly source: borrow<int32>;
    constructor(source: int32) { this.source = source; }
}

// ---
export function example(): int32 {
    let reader: Reader;
    if (true) {
        const inner = 5;
        reader = new Reader(inner);
    }
    return reader.source;
}
```

```errors
return reader.source;
       ^ LOAN02 This access conflicts with a loan that is still live.
```

A view can be moved, passed to functions and returned. The type of the function then says what it depends on.

```ts run [first(), second()] = [6, 9]
class Span {
    readonly low: borrow<int32, low>;
    readonly high: borrow<int32, high>;
    constructor(low: int32, high: int32) { this.low = low; this.high = high; }
}

function between(a: int32, b: int32): origins<Span, { low: a; high: b }> {
    return new Span(a, b);
}
// ---
export function first(): int32 { const a = 6; const b = 9; const s = between(a, b); return s.low; }
export function second(): int32 { const a = 6; const b = 9; const s = between(a, b); return s.high; }
```

`{ low: a; high: b }` gives the origin of each field. `origins<Span, a | b>` would also be correct and would say less.

## The source is in use

While a view is in use, the usual rules hold for its source: it can be read if the view only reads, and it cannot be touched if the view can change it.

```ts fails LOAN02
class Counter {
    slot: mut<int32>;
    constructor(slot: mut<int32>) { this.slot = slot; }
    add(this: mut<Counter>, n: int32): void { this.slot += n; }
}

// ---
export function example(): int32 {
    let total = 0;
    let counter = new Counter(total);
    counter.add(1);
    total = 10;
    counter.add(1);
    return total;
}
```

```errors
counter.add(1);
^ LOAN02 This access conflicts with a loan that is still live.
```

## Where views cannot go

Some places have no known end, and a view could be forgotten there while its source disappears. A view cannot be put into

- a [`Shared`](shared.md) or a `@reference` object,
- a variable that lives [across an `await` or `yield`](async.md),
- another thread.

Store a value of your own, or the position of the thing you want to find again.

## Restrictions

- A view that can change its source cannot be copied, because there would be two.
- An object cannot hold a view of itself.
- The place in a view cannot be exchanged. Make a new view.
