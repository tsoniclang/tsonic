---
title: "TypeScript habits and their Tsonic form"
description: "The same object can appear in several places in a TypeScript program. In Tsonic first decide who owns the value and which operations only need access to it."
spec: ["OWNERSHIP.md", "lld/03-ownership.md", "lld/06-closures.md", "lld/09-concurrency.md", "lld/17-arrays.md", "lld/20-records-and-patterns.md"]
---

## Put one item in two lists

A shop keeps one list of products and a second list of featured products. Keep each product in the catalogue and put its position in the second list.

```ts {file="featured.ts" call='feature()' gives='"tea"'}
type Product = { name: string, cents: int32 };

export function feature(): string {
    const catalogue: Product[] = [
        { name: "milk", cents: 100 },
        { name: "tea", cents: 80 }
    ];
    const featured: uint32[] = [1];
    return catalogue[featured[0]].name;
}
```

A position stays useful while the order stays fixed. Use stable keys in a map when products can change position.

## Go from a child to its parent

An object tree often links each child back to a parent. Store the nodes together and use `null` for a root without a parent.

```ts {file="parent.ts" call='parent()' gives='"Fruit"'}
type Section = { name: string, parent: uint32 | null };

export function parent(): string {
    const sections: Section[] = [
        { name: "Fruit", parent: null },
        { name: "Pear", parent: 0 }
    ];
    const up = sections[1].parent;
    return up === null ? "root" : sections[up].name;
}
```

The list owns the nodes. The child stores a number that can be used to find its parent.

## Connect a graph

Two towns can each list the other as a neighbour. Store a list of positions on each town.

```ts {file="road.ts" call='roundTrip()' gives='"Mill"'}
type Town = { name: string, roads: uint32[] };

export function roundTrip(): string {
    const towns: Town[] = [
        { name: "Mill", roads: [1] },
        { name: "Bay", roads: [0] }
    ];
    const across = towns[0].roads[0];
    const back = towns[across].roads[0];
    return towns[back].name;
}
```

The route can have a cycle without making either town own the other.

## Walk a linked list

A link can point to any position in the list. Stop at a link that holds `null`.

```ts {file="chain.ts" call='route()' gives='"ABC"'}
type Stop = { name: string, next: uint32 | null };

export function route(): string {
    const stops: Stop[] = [
        { name: "A", next: 2 },
        { name: "C", next: null },
        { name: "B", next: 1 }
    ];
    let at: uint32 | null = 0;
    let names = "";
    while (at !== null) {
        names += stops[at].name;
        at = stops[at].next;
    }
    return names;
}
```

The order of travel comes from the links. No object has to contain its successor.

## Decide what the second name means

For a class instance, TypeScript's `const copy = original` gives another name for the same object. To get an independent value, allow copying and request it.

```ts {file="style.ts" call='widths()' gives='"80 120"'}
import { Clone } from "lang:capabilities";

class Style implements Clone {
    width: int32;
    constructor(width: int32) { this.width = width; }
}

export function widths(): string {
    const original = new Style(80);
    let other = original.clone();
    other.width = 120;
    return `${original.width} ${other.width}`;
}
```

To keep just one owner, [lend the original](ownership.md) to a function instead.

## Make a new record with its own list

Spreading an object in TypeScript can leave both objects pointing at one array. Build a second list explicitly.

```ts {file="cart.ts" call='count()' gives='"1 2"'}
type Cart = { items: string[], paid: boolean };

export function count(): string {
    const cart: Cart = { items: ["tea"], paid: false };
    let larger = { ...cart, items: [...cart.items] };
    larger.items.push("milk");
    return `${cart.items.len()} ${larger.items.len()}`;
}
```

The inner spread copies each string. The outer spread skips the field being replaced.

## Lend a cached value

A cache can let its caller inspect a stored result. Return a borrow with the cache as its source.

```ts {file="cache.ts" call='lines()' gives='2'}
class Cache {
    lines: string[];
    constructor() { this.lines = ["red", "blue"]; }
    read(): borrow<string[], this> { return this.lines; }
}

export function lines(): uint32 {
    const cache = new Cache();
    const result = cache.read();
    return result.len();
}
```

The cache keeps its list. If a caller needs to change its own copy, build a fresh list as in the cart example.

## Return a counter

A TypeScript function can return `() => ++n`. In Tsonic an increment stands alone and a closure that changes captured state cannot be returned. Keep that state in a class.

```ts {file="counter.ts" call='tickets()' gives='"41 42"'}
class Counter {
    number: int32;
    constructor(start: int32) { this.number = start; }
    next(this: mut<this>): int32 {
        this.number++;
        return this.number;
    }
}

function counter(): Counter { return new Counter(40); }

export function tickets(): string {
    let issue = counter();
    return `${issue.next()} ${issue.next()}`;
}
```

Each call changes the same counter through its writable receiver.

## Filter a list in place

A loop over the elements borrows the list. To remove entries, walk the positions backwards and finish each read before changing the list.

```ts {file="filter.ts" call='left()' gives='"3 8"'}
export function left(): string {
    let scores: int32[] = [-1, 3, -2, 8];
    let i = scores.len();
    while (i > 0) {
        i--;
        if (scores[i] < 0) { scores.remove(i); }
    }
    return `${scores[0]} ${scores[1]}`;
}
```

Removing an item leaves the earlier positions unchanged. For a complete sort using exchanges, see [mapping, filtering, sorting and reducing](../collections/algorithms.md).

## Share one object between owners

If both owners need the same value after their calls end, give each a handle to a [Rc](../concurrency/shared.md) value.

```ts {file="shared.ts" call='heading()' gives='"Sale Sale"'}
import { Rc } from "common:rc";

class Title {
    text: string;
    constructor(text: string) { this.text = text; }
}

export function heading(): string {
    const first = new Rc<Title>(new Title("Sale"));
    const second = first.clone();
    return first.value.text + " " + second.value.text;
}
```

The copy makes another handle. Both handles lend the same title for reading.
