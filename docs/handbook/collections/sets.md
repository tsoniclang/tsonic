---
title: "Sets"
description: "A set keeps each key once. Use a set to answer whether a name has already appeared or to collect unique items in arrival order."
spec: ["lld/18-text-and-maps.md", "OWNERSHIP.md"]
---

## Record a first visit

Write the type of the keys between angle brackets. Use `insert` to put a key into the set. It returns `true` the first time and `false` if the key was already there.

```ts {file="visitors.ts" call="visits()" gives='"true, false, 1 visitor"'}
export function visits(): string {
    let visitors = new Set<string>();
    const first = visitors.insert("Ina");
    const second = visitors.insert("Ina");
    return `${first}, ${second}, ${visitors.len()} visitor`;
}
```

Keys follow the same rules as [map keys](maps.md). Use strings, whole numbers or booleans. Two strings match only when their [characters](../basics/characters.md) match exactly.

## Test membership

A set gives no value for a key. Use `contains` for a yes or no answer. A reading input lets a function consult the set without copying it.

```ts {file="tickets.ts" call="allowed(12)" gives="true"}
function admitted(tickets: Set<uint32>, number: uint32): boolean {
    return tickets.contains(number);
}

export function allowed(number: uint32): boolean {
    let tickets = new Set<uint32>();
    tickets.push(12);
    tickets.push(15);
    return admitted(tickets, number);
}
```

## Cancel a reservation

Use `remove` to take a key out. It gives `true` if the key was there. A second removal gives `false`.

```ts {file="seats.ts" call="cancel()" gives='"true then false"'}
export function cancel(): string {
    let seats = new Set<int32>();
    seats.insert(7);
    const first = seats.remove(7);
    const second = seats.remove(7);
    return `${first} then ${second}`;
}
```

## Visit keys in order

A [for…of loop](../functions/for-of.md) visits each key once in insertion order. A duplicate leaves the key where it was. A removed key that returns takes the last position.

```ts {file="stops.ts" call="route()" gives='"Pier, Market"'}
export function route(): string {
    let stops = new Set<string>();
    stops.push("Market");
    stops.push("Pier");
    stops.push("Pier");
    stops.remove("Market");
    stops.push("Market");

    let result: string[] = [];
    for (const name of stops) { result.push(name); }
    return result.join(", ");
}
```

The loop borrows the set for reading. A change inside the loop conflicts with that borrow.

```ts {file="remove.ts" refused="LOAN02"}
export function remove(): void {
    let seats = new Set<uint32>();
    seats.insert(7);
    for (const seat of seats) {
        seats.remove(seat);
    }
}
```

```errors
seats.remove(seat);
^ LOAN02 This access conflicts with a loan that is still live.
```

To remove all keys, use `clear`. To remove only some, gather those keys into a [list](lists.md) and remove them in a second loop.

```ts {file="remove.ts" call="remaining()" gives="1"}
export function remaining(): uint32 {
    let seats = new Set<uint32>();
    seats.insert(7);
    seats.insert(11);

    let expired: uint32[] = [];
    for (const seat of seats) {
        if (seat < 10) { expired.push(seat); }
    }
    for (const seat of expired) {
        seats.remove(seat);
    }
    return seats.len();
}
```

## Build a mailing list

A set has [one owner](../ownership/values.md). It cannot be copied or compared as a whole. Here a single set records the names already included. The function keeps the spelling of the first occurrence and compares later ones after converting them to lower case.

The call to `reserve` requests room for additional keys. It does not add keys.

```ts {file="names.ts" call="names()" gives='"Ina, Ravi, Jin"'}
function firstNames(lines: Slice<string>): string[] {
    let seen = new Set<string>();
    seen.reserve(lines.len());
    let result: string[] = [];

    for (const line of lines) {
        const name = line.trim();
        if (name.isEmpty()) { continue; }

        const key = name.toLowercase();
        if (seen.insert(key)) {
            result.push(name);
        }
    }

    seen.clear();
    return move(result);
}

export function names(): string {
    const lines = [
        " Ina", "Ravi", "ina", "", "Jin", "RAVI"
    ];
    const people = firstNames(lines);
    return people.join(", ");
}
```
