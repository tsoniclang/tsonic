---
title: "A cache with a fixed size"
description: "Keep two price lookups for later use. Update a saved price in place and replace the oldest entry when a third item arrives."
spec: ["lld/17-arrays.md", "lld/03-ownership.md", "lld/04-unions.md", "lld/20-records-and-patterns.md"]
---

## Represent an empty slot

A cache saves an answer so the next lookup can reuse it. This shop has space for two answers. A price of zero means a free sample, so reserve [null](../basics/absence.md) for an empty slot.

```ts {file="empty.ts" call="sample()" gives="0"}
type Price = { item: string, cents: int32 };
type Slot = Price | null;

export function sample(): int32 {
    const slots: Slot[2] = [{ item: "Sample", cents: 0 }, null];
    const first = slots[0];
    if (first === null) throw new Error("Missing sample");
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
        if (slot !== null && slot.item === name) return slot.cents;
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
        positions.add(`${next}`);
        next = (next + 1) % 2;
    }
    return positions.join(" ");
}
```

## Put the policy in one class

Save these files in `src` of a [program](../modules/programs.md) with the [globals library](../libraries/globals.md). Keep the two fields [private](../types/members.md). Only `put` changes them. The reader gets a price it can keep even when the cache replaces a slot.

```ts {file="prices.ts" project="prices"}
type Price = { item: string, cents: int32 };
type Slot = Price | null;

export class Prices {
    private slots: Slot[2];
    private next: uint32;

    constructor() {
        this.slots = [null, null];
        this.next = 0;
    }

    get(name: string): int32 | null {
        for (const slot of this.slots) {
            if (slot !== null && slot.item === name) return slot.cents;
        }
        return null;
    }

    put(this: mut<Prices>, name: string, cents: int32): void {
        for (let i: uint32 = 0; i < 2; i++) {
            const previous = this.slots[i];
            if (previous !== null && previous.item === name) {
                this.slots[i] = { item: name, cents: cents };
                return;
            }
        }
        this.slots[this.next] = { item: name, cents: cents };
        this.next = (this.next + 1) % 2;
    }
}
```

## See which entry leaves

Make `main.ts` the entry file. Tea arrives before rice. A second price for tea changes the saved answer. The third distinct item still replaces tea because the rule is first in, first out.

```ts {file="main.ts" project="prices" prints="Tea 110\nTea missing\nRice 90\nSample 0\n"}
import { console } from "js:globals";
import { Prices } from "./prices.ts";

function show(prices: Prices, item: string): void {
    const value = prices.get(item);
    if (value === null) {
        console.log(item + " missing");
    } else {
        console.log(`${item} ${value}`);
    }
}

export function main(): void {
    let prices = new Prices();
    prices.put("Tea", 120);
    prices.put("Rice", 90);
    prices.put("Tea", 110);
    show(prices, "Tea");
    prices.put("Sample", 0);
    show(prices, "Tea");
    show(prices, "Rice");
    show(prices, "Sample");
}
```

The bound is on the number of prices. A longer item name can still use more memory. A larger cache would also need more comparisons per lookup. A [map](../collections/maps.md) can locate an item by name when that cost matters.
