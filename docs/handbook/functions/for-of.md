---
title: "Looping over values"
description: "A `for…of` loop evaluates the source once and gives each item a fresh name. Use it when the values matter more than their positions."
spec: ["LANGUAGE.md", "lld/15-iteration-and-async.md", "lld/20-records-and-patterns.md", "lld/18-text-and-maps.md"]
---

## Read each item

A loop can read a fixed array, a list or a slice. Write `const` for the current item. The loop borrows the source for reading until it ends.

```ts {file="sum.ts" call='sum()' gives='45'}
export function sum(): int32 {
    const minutes: int32[] = [20, 15, 10];
    let total = 0;
    for (const entry of minutes) { total += entry; }
    return total;
}
```

Even when the item is unused, changing the source would invalidate that borrow.

```ts {file="append.ts" refused="LOAN02"}
export function extend(): void {
    let prices: int32[] = [100, 200];
    for (const price of prices) {
        prices.push(price);
    }
}
```

```errors
prices.push(price);
^ LOAN02 This access conflicts with a loan that is still live.
```

Build a second list or use an [index loop](loops.md#update-an-element-by-index) with a fixed end.

```ts {file="new.ts" call='length()' gives='4'}
export function length(): uint32 {
    const prices: int32[] = [100, 200];
    let result: int32[] = [];
    for (const price of prices) {
        result.push(price);
        result.push(price);
    }
    return result.len();
}
```

## Change a local copy

The item binding must use `const`. TypeScript also accepts `let` here.

```ts {file="binding.ts" refused="SYN03"}
export function sum(): int32 {
    let total = 0;
    for (let n of [2, 4]) { total += n; }
    return total;
}
```

```errors
for (let n of [2, 4]) { total += n; }
     ^ SYN03 expected Const found let The next token does not match the required syntax.
```

For a number, assign the item to a local `let` inside the loop. Changing the copy leaves the original element alone.

```ts {file="local.ts" call="sum()" gives="8"}
export function sum(): int32 {
    let total = 0;
    for (const n of [2, 4]) {
        let adjusted = n;
        adjusted++;
        total += adjusted;
    }
    return total;
}
```

## Read text by character

Each `char` holds one Unicode scalar value. Read `character.code` for its `uint32` number. A character outside the basic multilingual plane still takes one round.

```ts {file="text.ts" call='characters()' gives='3'}
export function characters(): int32 {
    let count = 0;
    for (const character of "a🍎b") { count++; }
    return count;
}
```

## Read a map or a set

Map entries arrive in insertion order. Use `key` and `value` in the loop or give them local names in a pattern. The entry itself cannot be saved as a value.

```ts {file="map.ts" call='summary()' gives='"tea 2 milk 1 "'}
export function summary(): string {
    let cart = new Map<string, int32>();
    cart.set("tea", 2);
    cart.set("milk", 1);
    let text = "";
    for (const { key: product, value } of cart) {
        text += `${product} ${value} `;
    }
    return text;
}
```

A set supplies each key once, also in insertion order.

```ts {file="set.ts" call='letters()' gives='"ba"'}
export function letters(): string {
    let seen = new Set<string>();
    seen.insert("b");
    seen.insert("a");
    seen.insert("b");
    let order = "";
    for (const letter of seen) { order += letter; }
    return order;
}
```

## Take the items of a sequence

A sequence gives ownership of each item to the loop. A call can supply a new sequence directly. Use `move` for one you have named.

```ts {file="jobs.ts" call='first()' gives='7'}
import { Sequence } from "lang:sequences";

function* jobs(): Sequence<int32> {
    yield 7;
    yield 9;
}

export function first(): int32 {
    const queue = jobs();
    for (const job of move(queue)) { return job; }
    return 0;
}
```

A `return`, `break` or error ends the current item and closes the sequence once. A `continue` ends just that item. A sequence can yield `null` as an item without ending.

## Supply your own collection

A [collection of your own](../collections/indexed.md) returns a cursor
from `[operators.iterate]`. The loop calls `[operators.next]` until the
cursor returns `null`. Here the cursor produces the numbers 3 and 4.

```ts {file="custom.ts" call="last()" gives="4"}
import { operators } from "lang:arithmetic";

class Steps {
    n: int32;
    constructor(start: int32) { this.n = start; }
    [operators.next](this: mut<Steps>): int32 | null {
        if (this.n >= 5) { return null; }
        const value = this.n;
        this.n += 1;
        return value;
    }
}

class Row {
    start: int32;
    constructor() { this.start = 3; }
    [operators.iterate](this: Row): origins<Steps, this> {
        return new Steps(this.start);
    }
}
class Row {
    items: int32[];
    constructor() { this.items = [3, 4]; }
    [operators.iterate](this: Row): origins<Walk, this> {
        return new Walk(this.items);
    }
}

export function last(): int32 {
    let number: int32 = 0;
    for (const item of new Row()) { number = item; }
    return number;
}
```

The loop evaluates the source once. A borrowed collection cannot cross `await` or `yield` inside the loop unless this function owns the source.

## Count orders by product

The first loop reads lines from a receipt and adds their quantities to a map. The second loop reads the map in the order the products first appeared. Repeating a product changes its count and keeps its place.

```ts {file="receipt.ts" call="summary()" gives='"tea 5, milk 1"'}
type Line = { product: string, units: int32 };

function inventory(lines: Line[]): Map<string, int32> {
    let stock = new Map<string, int32>();
    for (const line of lines) {
        const key = line.product;
        const previous = stock.get(key) ?? 0;
        stock.set(key, previous + line.units);
    }
    return move(stock);
}

export function summary(): string {
    const lines: Line[] = [
        { product: "tea", units: 2 },
        { product: "milk", units: 1 },
        { product: "tea", units: 3 }
    ];
    const totals = inventory(lines);
    let report = "";
    for (const { key, value } of totals) {
        if (report !== "") { report += ", "; }
        report += `${key} ${value}`;
    }
    return report;
}
```
