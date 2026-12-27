---
title: "Collections of your own"
description: "Implement Indexed to let a loop read the items in your class. The class decides how many items to offer and which stored value stands at each position."
spec: ["LANGUAGE.md", "lld/15-iteration-and-async.md", "lld/17-arrays.md"]
---

## Make a class work in a loop

A collection of colours offers strings. The [class](../types/classes.md) declares this with `implements Indexed<string>`. The two required methods are `count` and `at`. The first gives the number of colours and the second lends the colour at an index.

```ts {file="paint.ts" call="names()" gives='"red green blue"'}
class Palette implements Indexed<string> {
    shades: string[3];

    constructor() {
        this.shades = ["red", "green", "blue"];
    }

    count(): uint32 {
        return 3;
    }

    at(position: uint32): borrow<string, this> {
        return this.shades[position];
    }
}

export function names(): string {
    let colours: string[] = [];
    for (const name of new Palette()) {
        colours.add(name);
    }
    return colours.join(" ");
}
```

The result type `borrow<string, this>` says the colour comes from this object. The [borrow](../ownership/returns.md) lets the loop read the colour without taking it out of the collection.

The loop evaluates the source once and calls `count()` once. It asks for positions 0, 1 and 2 in that order. A temporary such as this new palette lives until the loop ends. The loop cannot change the source while it borrows the items.

## Declare the interface

Matching names and types are insufficient. The class must explicitly say which [interface](../types/interfaces.md) it implements. A loop also needs an unambiguous choice of element type.

```ts {file="paint.ts" refused="LOOP03"}
class Palette {
    shades: string[2];
    constructor() { this.shades = ["red", "green"]; }
    count(): uint32 { return 2; }
    at(position: uint32): borrow<string, this> {
        return this.shades[position];
    }
}

export function count(): uint32 {
    let size: uint32 = 0;
    for (const name of new Palette()) { size += 1; }
    return size;
}
```

```errors
for (const name of new Palette()) { size += 1; }
                   ^ LOOP03 expected Iterable found Palette Only an array, a list, a map, a set, a text, a sequence or a value with exactly one Indexed<T> can stand after of. After for await it is an AsyncSequence.
```

Add `implements Indexed<string>` as in the first example. The compiler checks each required method against its declaration.

## Take different kinds of collection

A [generic bound](../generics/bounds.md) can ask for `Indexed<int32>`. Both arrays and lists already provide it. The same function can take an instance of your class.

```ts {file="sales.ts" call="combined()" gives="22"}
function total<T extends Indexed<int32>>(items: T): int32 {
    let result = 0;
    for (const value of items) { result += value; }
    return result;
}

export function combined(): int32 {
    const first = [2, 5];
    const second: int32[] = [8, 7];
    return total(first) + total(second);
}
```

## Deal with an unavailable item

A count says how many positions to ask for. An [external collection](../modules/external-classes.md) might change between calls. The `at` method can [throw](../errors/throwing.md) if a requested item is no longer there. The loop stops at that item.

```ts {file="seats.ts" call="list()" throws="Seat is no longer available"}
class Seats implements Indexed<int32> {
    available: int32[1];
    constructor() { this.available = [12]; }
    count(): uint32 { return 2; }

    at(position: uint32): borrow<int32, this> {
        if (position > 0) {
            throw new Error("Seat is no longer available");
        }
        return this.available[position];
    }
}

export function list(): int32 {
    let total = 0;
    for (const seat of new Seats()) {
        total += seat;
    }
    return total;
}
```

## Read the latest entries first

The class can choose an order different from the order in storage. This log keeps its lines in arrival order. For position zero it lends the last line. A caller can stop after two entries without asking for the third.

```ts {file="changes.ts" call="newest()" gives='"Packed / Paid"'}
class Updates implements Indexed<string> {
    lines: string[];

    constructor() {
        this.lines = ["Ordered", "Paid", "Packed"];
    }

    count(): uint32 {
        return this.lines.count;
    }

    at(position: uint32): borrow<string, this> {
        const size = this.lines.count;
        if (position >= size) {
            throw new Error("No such entry");
        }
        return this.lines[size - 1 - position];
    }
}

export function newest(): string {
    let recent: string[] = [];
    for (const line of new Updates()) {
        recent.add(line);
        if (recent.count === 2) { break; }
    }
    return recent.join(" / ");
}
```
