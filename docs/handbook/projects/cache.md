---
title: "A cache with a fixed size"
description: "Keep two price lookups for later use. Update a saved price in place and replace the oldest entry when a third item arrives."
spec: ["lld/17-arrays.md", "lld/05-generics.md", "lld/03-ownership.md", "lld/04-unions.md", "lld/20-records-and-patterns.md"]
---

## Represent an empty slot

A cache saves an answer so the next lookup can reuse it. This shop has space for two answers. A price of zero means a free sample, so reserve [null](../basics/absence.md) for an empty slot.

```ts {file="empty.ts" call="sample()" gives="0"}
type Price = { item: string, cents: int32 };
type Slot = Price | null;

export function sample(): int32 {
    const slots: Slot[2] = [{ item: "Sample", cents: 0 }, null];
    const first = slots[0];
    if (first === null) {
        throw new Error("Missing sample");
    }
    return first.cents;
}
```

## Look for an item

A [fixed array](../collections/arrays.md) has exactly the number of elements in its type. Checking two slots costs at most two name comparisons. Each iteration skips an empty slot before reading the name.

```ts {file="find.ts" call='[lookup("Tea"), lookup("Rice")]' gives="[120, null]"}
type Price = { item: string, cents: int32 };
type Slot = Price | null;

export function lookup(name: string): int32 | null {
    const slots: Slot[2] = [null, { item: "Tea", cents: 120 }];
    for (const slot of slots) {
        if (slot !== null && slot.item === name) {
            return slot.cents;
        }
    }
    return null;
}
```

## Select the next slot

The first new item goes into slot 0, the second into slot 1. Then start again at 0. The [remainder](../basics/arithmetic.md) after division by 2 gives this cycle. Updating an existing item leaves the next slot unchanged.

```ts {file="rotation.ts" call="order()" gives='"0 1 0 1"'}
export function order(): string {
    let next: uint32 = 0;
    let positions: string[] = [];
    for (let i = 0; i < 4; i++) {
        positions.push(`${next}`);
        next = (next + 1) % 2;
    }
    return positions.join(" ");
}
```

## Store another type or change the size

Keep the same replacement policy. Give the [class](../generics/classes.md) a type parameter for the value and a [size parameter](../generics/values.md) for the number of slots. One array remembers the item names and another their values. The two entries at the same index belong together. Only `put` changes them.

`Copy` lets `get` return a copy. Choose a value type such as `string` or `int32` where `null` can mean a miss. A cache needs at least one slot. Keep the check in its constructor so a call of `put` always has a destination.

Save the two files below in `src` of a [program](../modules/programs.md) with the [globals library](../libraries/globals.md).

```ts {file="cache.ts" project="prices"}
import { Copy } from "lang:capabilities";
import { comptime } from "lang:comptime";

export class Cache<
    T extends Copy,
    Size extends comptime<uint32>
> {
    private keys: (string | null)[Size];
    private values: (T | null)[Size];
    private next: uint32;

    constructor() {
        if (Size === 0) {
            throw new Error("A cache needs at least one slot");
        }
        this.keys = new (string | null)[Size]();
        this.values = new (T | null)[Size]();
        this.next = 0;
    }

    private find(name: string): uint32 | null {
        for (let i: uint32 = 0; i < Size; i++) {
            const key = this.keys[i];
            if (key !== null && key === name) {
                return i;
            }
        }
        return null;
    }

    get(name: string): T | null {
        const index = this.find(name);
        if (index === null) { return null; }
        return this.values[index];
    }

    put(this: mut<Cache<T, Size>>, name: string, value: T): void {
        const index = this.find(name);
        if (index !== null) {
            this.values[index] = value;
            return;
        }
        this.keys[this.next] = name;
        this.values[this.next] = value;
        this.next = (this.next + 1) % Size;
    }
}
```

## See which entry leaves

Make `main.ts` the entry file. Tea arrives before rice. A second price for tea changes the saved answer. The third distinct item still replaces tea because the rule is first in, first out. Another cache holds three shelf labels, so it still knows where to find tea.

```ts {file="main.ts" project="prices" prints="Tea 110\nTea missing\nRice 90\nSample 0\nTea on shelf A\n"}
import { console } from "js:globals";
import { Cache } from "./cache.ts";

function show(prices: Cache<int32, 2>, item: string): void {
    const value = prices.get(item);
    if (value === null) {
        console.log(item + " missing");
    } else {
        console.log(`${item} ${value}`);
    }
}

export function main(): void {
    let prices = new Cache<int32, 2>();
    prices.put("Tea", 120);
    prices.put("Rice", 90);
    prices.put("Tea", 110);
    show(prices, "Tea");
    prices.put("Sample", 0);
    show(prices, "Tea");
    show(prices, "Rice");
    show(prices, "Sample");

    let shelves = new Cache<string, 3>();
    shelves.put("Tea", "A");
    shelves.put("Rice", "B");
    shelves.put("Sample", "C");
    const shelf = shelves.get("Tea") ?? "unknown";
    console.log("Tea on shelf " + shelf);
}
```

The bound is on the number of entries. A longer item name can still use more memory. A larger cache would also need more comparisons per lookup. A [map](../collections/maps.md) can locate an item by name when that cost matters.
