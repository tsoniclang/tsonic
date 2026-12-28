---
title: "Map, filter, reduce and sort"
description: "Tsonic lists have no methods named map, filter, reduce or sort. Write a loop for one use, or pass a function to a reusable loop."
spec: ["lld/17-arrays.md", "lld/06-closures.md", "GENERICS.md"]
---

## Map each element to a new value

A map operation visits each element in order and stores the result of a function in a new list. For example, put the price on each label.

```ts {file="labels.ts" call="labels()" gives='"30 cents, 90 cents"'}
export function labels(): string {
    const prices: int32[] = [30, 90];
    let names: string[] = [];
    for (const price of prices) {
        names.push(`${price} cents`);
    }
    return names.join(", ");
}
```

To reuse the loop, pass the conversion as an input. The [type parameters](../generics/functions.md) give names to the input and result types. A [slice](slices.md) accepts a list, a fixed array or part of either.

```ts {file="prices.ts" call="labels()" gives='"30 cents, 90 cents, 125 cents"'}
function map<T, U>(
    items: Slice<T>,
    convert: (item: T) => U
): origins<U[], items | convert> {
    let result: U[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(convert(item));
    }
    return move(result);
}

export function labels(): string {
    const cents: int32[] = [30, 90, 125];
    const text = map<int32, string>(cents, price => `${price} cents`);
    return text.join(", ");
}
```

The [origins](../ownership/origins.md) name where any borrowed part of an item in the result could come from. The compiler needs this information before it knows the element types.

The [arrow function](../functions/arrows.md) supplies the conversion. The list has one owner. The word `move` gives ownership of the complete result to the caller.

## Filter by a test

A filter keeps the elements for which a test gives `true`. This loop drops the blank names.

```ts {file="names.ts" call="names()" gives='"Pier, Garden"'}
export function names(): string {
    const stops = ["Pier", "", "Garden"];
    let open: string[] = [];
    for (const stop of stops) {
        if (!stop.isEmpty()) { open.push(stop); }
    }
    return open.join(", ");
}
```

Here the input keeps all its items. The result needs copies of the selected ones. The [bound](../generics/capabilities.md) `Copy` allows the compiler to make these copies.

```ts {file="places.ts" call="available()" gives='"Pier, Garden"'}
import { Copy } from "lang:capabilities";

function filter<T extends Copy>(
    items: Slice<T>,
    keep: (item: T) => boolean
): origins<T[], items> {
    let result: T[] = [];
    for (const item of items) {
        if (keep(item)) { result.push(item); }
    }
    return move(result);
}

export function available(): string {
    const names = ["Pier", "", "Garden"];
    const open = filter<string>(names, name => !name.isEmpty());
    return open.join(", ");
}
```

## Reduce a list to one result

A reduction carries a running result from one item to the next. Start at zero to add prices. For an empty input the function returns the starting value.

```ts {file="price.ts" call="sum()" gives="245"}
import { add } from "common:checked";

export function sum(): int32 {
    const prices = [30, 90, 125];
    let total = 0;
    for (const price of prices) {
        total = add(total, price);
    }
    return total;
}
```

Use an input for the starting value and another for the operation.

```ts {file="total.ts" call="sum()" gives="245"}
import { add } from "common:checked";

function reduce<T>(
    items: Slice<T>,
    start: int32,
    combine: (total: int32, item: T) => int32
): int32 {
    let result = start;
    for (const item of items) {
        result = combine(result, item);
    }
    return result;
}

export function sum(): int32 {
    const prices = [30, 90, 125];
    return reduce<int32>(
        prices, 0, (total, price) => add(total, price)
    );
}
```

This version takes any element type and keeps an integer total. A different total type changes the type of `start`, the first input and result of `combine`, and the result of `reduce`.

## Find one element or test the list

For `find`, return the first element that passes the test. For `includes`, stop when the item equals the one you want. Use the same early return for `some` on the first success and `every` on the first failure. With no items, `some` gives false and `every` gives true.

```ts {file="search.ts" call="search()" gives='"8, true, true, false"'}
function find(items: Slice<int32>): int32 | null {
    for (const item of items) {
        if (item > 5) {
            return item;
        }
    }
    return null;
}

function includes(items: Slice<int32>, number: int32): boolean {
    for (const item of items) {
        if (item === number) {
            return true;
        }
    }
    return false;
}

function some(items: Slice<int32>): boolean {
    for (const item of items) {
        if (item > 5) {
            return true;
        }
    }
    return false;
}

function every(items: Slice<int32>): boolean {
    for (const item of items) {
        if (item <= 5) {
            return false;
        }
    }
    return true;
}

export function search(): string {
    const weights = [3, 8, 6];
    const first = find(weights) ?? 0;
    return `${first}, ${includes(weights, 6)}, ` +
        `${some(weights)}, ${every(weights)}`;
}
```

## Sort without losing the order of equal items

An insertion sort starts with one item in order. It takes the next item and exchanges it with its neighbour until it belongs where it stands. The test `before` must give `true` only if the first item belongs strictly earlier. Equal items never cross, so this sort is stable.

The slice is [borrowed for change](../ownership/ownership.md). The same function can sort the whole list or just a part of it. No element needs a copy. For a list in reverse order the number of exchanges grows with the square of the number of items. This makes the method suitable for small lists.

```ts {file="queue.ts" call="queue()" gives='"Noa, Lee, Alex"'}
type Job = { name: string, priority: int32 };

function sort<T>(
    items: mut<Slice<T>>,
    before: (a: T, b: T) => boolean
): void {
    let next: uint32 = 1;
    while (next < items.len()) {
        let here = next;
        while (here > 0 && before(items[here], items[here - 1])) {
            items.swap(here, here - 1);
            here -= 1;
        }
        next += 1;
    }
}

function earlier(a: Job, b: Job): boolean {
    return a.priority < b.priority;
}

export function queue(): string {
    let jobs: Job[] = [
        { name: "Alex", priority: 2 },
        { name: "Noa", priority: 1 },
        { name: "Lee", priority: 1 }
    ];

    sort<Job>(jobs, earlier);
    return `${jobs[0].name}, ${jobs[1].name}, ${jobs[2].name}`;
}
```

Noa and Lee have the same priority. They move ahead of Alex and remain in the order in which they entered the queue.

## Sort a longer list

Use insertion sort above for a small collection or a slice. For a longer list of elements that can be copied implicitly, merge sort does less work in the worst case. It uses extra space for a second list.

Start with sorted runs of one element. Each pass joins neighbouring runs, doubling their width. Pick from the left run on a tie to keep the order of equal items. Compute each boundary from the remaining count to avoid overflowing a large unsigned index.

```ts {file="queue.ts" call="queue()" gives='"Noa, Lee, Ana, Alex, Tim"'}
import { Copy } from "lang:capabilities";

type Job = { name: string, priority: int32 };

function boundary(from: uint32, width: uint32, count: uint32): uint32 {
    return width >= count - from ? count : from + width;
}

function sort<T extends Copy>(
    items: mut<T[]>, before: (a: T, b: T) => boolean
): void {
    let width: uint32 = 1;
    while (width < items.len()) {
        let next: T[] = [];
        next.reserve(items.len());
        let start: uint32 = 0;
        while (start < items.len()) {
            const middle = boundary(start, width, items.len());
            const end = boundary(middle, width, items.len());
            let a = start;
            let b = middle;
            while (a < middle || b < end) {
                if (a === middle ||
                    (b < end && before(items[b], items[a]))) {
                    next.push(items[b]);
                    b++;
                } else {
                    next.push(items[a]);
                    a++;
                }
            }
            start = end;
        }
        items = move(next);
        width = boundary(width, width, items.len());
    }
}

export function queue(): string {
    let jobs: Job[] = [
        { name: "Alex", priority: 2 }, { name: "Noa", priority: 1 },
        { name: "Lee", priority: 1 }, { name: "Tim", priority: 2 },
        { name: "Ana", priority: 1 }
    ];
    sort<Job>(jobs, (a, b) => a.priority < b.priority);
    let names: string[] = [];
    for (const job of jobs) { names.push(job.name); }
    return names.join(", ");
}
```
