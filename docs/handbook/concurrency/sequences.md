---
title: "Producing a sequence"
description: "Write a generator to give its caller one item at a time. The caller chooses how many items to read."
spec: ["lld/15-iteration-and-async.md", "lld/09-concurrency.md", "RESOURCES.md"]
---

## Give the caller one item

Write `function*` for a generator. Calling it gives a `Sequence<T>`, where `T` is the type of each item. A [`for…of` loop](../functions/for-of.md) starts the body when it asks for the first item.

```ts {file="tickets.ts" call="labels()" gives='"A1 A2 A3"'}
import { Sequence } from "lang:sequences";

function* tickets(): Sequence<string> {
    yield "A1";
    yield "A2";
    yield "A3";
}

export function labels(): string {
    let result = "";
    for (const ticket of tickets()) {
        if (result !== "") { result += " "; }
        result += ticket;
    }
    return result;
}
```

Each `yield` hands over one value and pauses the generator. The next request resumes after the `yield`. Reaching the end finishes the sequence. Unlike a TypeScript generator, a Tsonic generator receives no value in return for a `yield`.

Each advance needs exclusive access to the sequence until it supplies an item, ends or throws. A callback cannot advance the same sequence while the first advance is still running. A yielded `null` is an item when the item type allows it. It does not mean the sequence has ended.

## Give the generator its inputs

The caller can store the sequence before the body starts. This means the body cannot borrow a caller's object. Give it [ownership](../ownership/ownership.md) of the inputs it needs.

```ts {file="rows.ts" refused="SUSPEND01"}
import { Sequence } from "lang:sequences";

class Range {
    size: int32;
    constructor(size: int32) { this.size = size; }
}

export function* rows(range: Range): Sequence<int32> {
    for (let i = 1; i <= range.size; i += 1) {
        yield i;
    }
}
```

```errors
export function* rows(range: Range): Sequence<int32> {
                      ^ SUSPEND01 The result or an input does not fit a function that waits or yields. A generator runs after its call, so it cannot borrow an input. Write owned<T> for it.
```

An `owned` input belongs to the sequence. If a variable holds the sequence, move it into the loop. Each iteration owns the item it gets. A generator can never yield a borrow.

```ts {file="rows.ts" call="last()" gives="3"}
import { Sequence } from "lang:sequences";

class Range {
    size: int32;
    constructor(size: int32) { this.size = size; }
}

function* rows(range: owned<Range>): Sequence<int32> {
    for (let i = 1; i <= range.size; i += 1) {
        yield i;
    }
}

export function last(): int32 {
    const values = rows(new Range(3));
    let number = 0;
    for (const row of move(values)) {
        number = row;
    }
    return number;
}
```

## Pass on another sequence

Use `yield*` to pass on every item of another sequence with the same item type. An ordinary `yield` adds one item. The caller here collects an exported sequence into an array.

```ts {file="route.ts" call="[...route()]" gives='["Depot", "Mill", "Lake", "Depot"]'}
import { Sequence } from "lang:sequences";

function* stops(): Sequence<string> {
    yield "Mill";
    yield "Lake";
}

export function* route(): Sequence<string> {
    yield "Depot";
    yield* stops();
    yield "Depot";
}
```

## Stop early

A `break`, `return` or error that leaves the loop closes its sequence. The generator runs its [`finally` blocks](../errors/finally.md) and releases its local values. A `finally` reached while closing cannot ask the caller to wait for one more item.

```ts {file="report.ts" refused="CLOSE01"}
import { Sequence } from "lang:sequences";

export function* report(): Sequence<string> {
    try {
        yield "Data";
    } finally {
        yield "End";
    }
}
```

```errors
yield "End";
^ CLOSE01 Cleanup reached while closing a sequence cannot suspend again.
```

Put the last item on the normal path, outside the cleanup. If a generator throws, the loop receives the error when it asks for the next item. The [rules for borrowed values](borrows.md) apply whenever the generator pauses. An item requiring [explicit completion](../errors/finish.md) has to be finished on every iteration. The loop cannot abandon the rest of such a sequence.

## Read the first matching label

A generator method owns its receiver. The `*` goes before the method name. This method marks the end of a complete report with `"End"`. A reader looking for just one label never asks for that marker.

```ts {file="press.ts" call='[find("B2"), find("B8")]' gives='["B2", "Missing"]'}
import { Sequence } from "lang:sequences";

class Press {
    prefix: string;
    count: int32;

    constructor(prefix: string, count: int32) {
        this.prefix = prefix;
        this.count = count;
    }

    *labels(this: owned<Press>): Sequence<string> {
        for (let n = 1; n <= this.count; n += 1) {
            yield `${this.prefix}${n}`;
        }
        yield "End";
    }
}

export function find(wanted: string): string {
    const machine = new Press("B", 5);
    for (const label of move(machine).labels()) {
        if (label === "End") { break; }
        if (label === wanted) { return label; }
    }
    return "Missing";
}
```

The first call ends after two items. The second reaches the marker. If making the next item itself needs to wait, use an [async sequence](async-sequences.md).
