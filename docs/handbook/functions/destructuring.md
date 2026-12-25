---
title: "Destructuring"
description: "Use a pattern to give parts of one value their own names. Braces select fields and brackets select positions."
spec: ["lld/20-records-and-patterns.md", "lld/03-ownership.md", "lld/15-iteration-and-async.md"]
---

## Read fields by name

The name after the colon is the local name. Nest braces to go down another level. The expression on the right runs once.

```ts {file="delivery.ts" call='label()' gives='"Lee, Harbour"'}
export function label(): string {
    const order = { name: "Lee", address: { city: "Harbour" } };
    const { name: customer, address: { city } } = order;
    return customer + ", " + city;
}
```

Records and classes expose public fields. Name each field once. For a union, first [narrow](../types/unions.md) to one member. Quoted and computed names cannot stand in a pattern.

## Read positions and leave gaps

A comma can skip a position. A gap in a fixed array must still be within its length. A gap in a list does not read an element.

```ts {file="score.ts" call='score()' gives='17'}
export function score(): int32 {
    const values = [8, 2, 9];
    const [home, , away] = values;
    return home + away;
}
```

An array position outside the length is always an error. A missing list element throws unless it has a default.

## Use a default

A field default applies when the field is `null`. A list default applies when the position is missing. A present element that holds `null` stays `null`.

```ts {file="defaults.ts" call='delivery()' gives='"door 4 7"'}
type Stop = { gate: string | null };

export function delivery(): string {
    const stop: Stop = { gate: null };
    const { gate = "door" } = stop;
    const times: int32[] = [4];
    const [first, last = first + 3] = times;
    return `${gate} ${first} ${last}`;
}
```

Only a needed default runs. It can use an earlier name. A default for a part that cannot be missing is an error.

## Collect the remaining fields or elements

The rest goes last and gets one name. It owns its contents, so use a new value or move the old one. A field rest needs at least one field. An element rest is a list and may be empty.

```ts {file="tail.ts" call='summary()' gives='"24 pears 2"'}
export function summary(): string {
    const row = { id: 24, name: "pears", count: 3 };
    const { id, ...product } = move(row);
    const stock = [5, 7, 8];
    const [first, ...tail] = move(stock);
    return `${id} ${product.name} ${tail.count}`;
}
```

From an existing place a `const` pattern borrows each part for reading or copies it when copying is implicit. A `let` pattern on an existing place needs implicit copies. A new value gives up its parts and releases the unused ones.

## Choose a source you can take apart

A class that owns cleanup or has identity cannot be dismantled. Borrow its public fields instead. The same applies to classes with borrowed fields, even private ones.

```ts {file="borrow.ts" refused="PATTERN03"}
@reference
class Entry {
    id: int32;
    constructor(id: int32) { this.id = id; }
}

export function entry(): int32 {
    const { id } = new Entry(9);
    return id;
}
```

```errors
const { id } = new Entry(9);
      ^ PATTERN03 This value cannot be taken apart, because its parts belong together or to something else.
```

```ts {file="place.ts" call='entry()' gives='9'}
@reference
class Entry {
    id: int32;
    constructor(id: int32) { this.id = id; }
}

export function entry(): int32 {
    const record = new Entry(9);
    const { id } = record;
    return id;
}
```

## Match an input or a loop item

A function with a body can unpack an input. Its access is still the access of the whole input. When a result needs a named origin, give the whole input a name and unpack inside.

```ts {file="area.ts" call='area()' gives='12'}
type Mat = { width: int32, depth: int32 };

function size({ width, depth }: Mat): int32 {
    return width * depth;
}

export function area(): int32 {
    const mats: Mat[] = [{ width: 3, depth: 4 }];
    let sum = 0;
    for (const { width, depth } of mats) sum += size({ width, depth });
    return sum;
}
```

Function types and declarations without a body keep parameter names. Map loops have [their own entry pattern](for-of.md#read-a-map-or-a-set). A `catch` or `using` needs a single name.

## Assign several places

All right-hand values are ready before any destination is written. A direct bracket pair with matching positions can even hold values of different types. A default, rest, spread or written type makes the right side an ordinary collection instead.

```ts {file="swap.ts" call='finish()' gives='"7 3"'}
export function finish(): string {
    let first = 3;
    let second = 7;
    [first, second] = [second, first];
    return `${first} ${second}`;
}
```

Positions are then written left to right. If a later destination fails, an earlier write stands. The same destination twice is an error when the compiler can identify it.

```ts {file="write.ts" call='value()' gives='9'}
export function value(): int32 {
    let i: uint32 = 0;
    let values = [2, 4];
    [i, values[i]] = [1, 9];
    return values[1];
}
```

A failure while collecting parts leaves every destination alone. For owners that cannot be copied, move both right-hand values. The special `split` operation on slices lends two parts instead of taking them apart.
