---
title: "Values, copies and identity"
description: "An owner is responsible for a value until the value is transferred or released. A borrow lets other code use the value while the owner keeps it alive."
spec: ["OWNERSHIP.md", "lld/03-ownership.md"]
---

When you make a list, its owner is responsible for keeping it alive and releasing it. A borrow gives a reader temporary access to that list. A move transfers responsibility to a new owner. Tsonic has no garbage collector that keeps the same object alive for two independent names. Even on a platform with garbage collection, the language checks who owns each value.

## Start with two numbers

Assigning a number to a new variable copies its value. Changing the second variable leaves the first one alone.

```ts {file="price.ts" call='prices()' gives='"90, 95"'}
export function prices(): string {
    const regular = 90;
    let holiday = regular;
    holiday += 5;
    return `${regular}, ${holiday}`;
}
```

The same rule applies to booleans, strings and records made entirely of fields that allow implicit copying.

## Keep a list in one place

A list has one owner. A function can still read it many times. When the call ends, the owner can add another name.

```ts {file="visits.ts" call='visits()' gives='"1 then 2"'}
function count(names: string[]): uint32 {
    return names.len();
}

export function visits(): string {
    let names: string[] = ["Lee"];
    const before = count(names);
    names.push("Ali");
    return `${before} then ${count(names)}`;
}
```

An input written `names: string[]` borrows the list for reading. To hand the whole list over, use [move](ownership.md).

## Transfer a value

Moving a list gives the destination ownership. The old name has no value left to read.

```ts {file="queue.ts" refused="LOCAL01"}
export function count(): uint32 {
    const waiting: string[] = ["Ira"];
    const seated = move(waiting);
    return waiting.len();
}
```

```errors
return waiting.len();
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

Read the new owner. The transfer works even with `const` because it never changes the list's contents.

```ts {file="seated.ts" call='count()' gives='1'}
export function count(): uint32 {
    const waiting: string[] = ["Ira"];
    const seated = move(waiting);
    return seated.len();
}
```

## Decide how to compare two values

For ordinary data, compare the fields that define equality for the problem. Here two seats with the same row and number describe the same booking location.

```ts {file="seat.ts" call='same()' gives='true'}
type Seat = { row: string, number: int32 };

function matches(left: Seat, right: Seat): boolean {
    return left.row === right.row && left.number === right.number;
}

export function same(): boolean {
    return matches({ row: "J", number: 4 }, { row: "J", number: 4 });
}
```

Two independent devices with the same settings can still be different objects. A [reference class](reference.md) gives each instance an identity that survives a move.

## End an owner's lifetime

A local owner that still holds a value at the end of its block releases it there. Here the temporary list ends in the inner block. Only a copied count leaves it.

```ts {file="scope.ts" call='count()' gives='2'}
export function count(): uint32 {
    let saved: uint32;
    {
        const batch: int32[] = [3, 9];
        saved = batch.len();
    }
    return saved;
}
```

A borrowed element cannot outlive the list that stores it. See [returning borrows](returns.md) and [order of release](../errors/release-order.md).
