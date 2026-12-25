---
title: "Copies and copy permissions"
description: "A type determines whether assignment can copy its value. A class can opt into automatic copies or require the caller to write `copy`."
spec: ["OWNERSHIP.md", "lld/03-ownership.md", "lld/17-arrays.md"]
---

## Change a copy independently

The fields of a record determine whether it allows an implicit copy. A number, a boolean and a string all qualify.

```ts {file="label.ts" call='labels()' gives='"A1 A2"'}
export function labels(): string {
    const first = { row: "A", number: 1 };
    let second = first;
    second.number++;
    return `${first.row}${first.number} ${second.row}${second.number}`;
}
```

The same rule applies to a union when every alternative allows implicit copying. A class needs a declaration even when its fields are all numbers.

## Allow automatic copies of a class

Declare `implements ImplicitlyCopyable` for a value such as a coordinate. Every field has to permit the same operation.

```ts {file="cell.ts" call='columns()' gives='"4 5"'}
class Cell implements ImplicitlyCopyable {
    column: int32;
    constructor(column: int32) { this.column = column; }
}

export function columns(): string {
    const start = new Cell(4);
    let cursor = start;
    cursor.column++;
    return `${start.column} ${cursor.column}`;
}
```

The copy includes each field in declaration order. It does not run the constructor. A compiler can avoid a physical copy when the result is indistinguishable.

## Require a request for each copy

With `Copyable`, the caller can write `copy` to obtain a second value. A plain assignment that needs its own owner is refused.

```ts {file="backup.ts" refused="BODY04"}
class Settings implements Copyable {
    width: int32;
    constructor(width: int32) { this.width = width; }
}

export function restore(): int32 {
    const saved = new Settings(80);
    let current = saved;
    return current.width;
}
```

```errors
let current = saved;
              ^ BODY04 expected ImplicitlyCopyable found Settings This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away, or copy(…) to keep it. A return does not do that by itself either.
```

Write the copy where you create the independent owner. Reading an input still needs no copy.

```ts {file="settings.ts" call='restore()' gives='80'}
class Settings implements Copyable {
    width: int32;
    constructor(width: int32) { this.width = width; }
}

export function restore(): int32 {
    const saved = new Settings(80);
    let current = copy(saved);
    current.width = 120;
    return saved.width;
}
```

A class with its own cleanup or required completion cannot request this operation. A stored exclusive borrow cannot be duplicated. A copy of a [read view](views.md) still depends on the original source.

## Build a fresh list

A list cannot be copied with `copy`. A record or class containing one cannot use fieldwise copying either.

```ts {file="list.ts" refused="CAP04"}
export function length(): uint32 {
    const names: string[] = ["Min"];
    const more = copy(names);
    return more.count;
}
```

```errors
const more = copy(names);
                  ^ CAP04 The value does not support the requested copy.
```

When elements permit automatic copying, a spread makes the work of building a new list visible.

```ts {file="spread.ts" call='length()' gives='"1 and 2"'}
export function length(): string {
    const names: string[] = ["Min"];
    let more = [...names];
    more.add("Ali");
    return `${names.count} and ${more.count}`;
}
```

## Observe a copy at a call

A read argument that permits implicit copying gets its value when its turn comes. The second input here changes the original while the first keeps the earlier number.

```ts {file="before.ts" call='price()' gives='"5 then 8"'}
function record(before: int32, actual: mut<int32>): string {
    actual += 3;
    return `${before} then ${actual}`;
}

export function price(): string {
    let amount = 5;
    return record(amount, amount);
}
```

An input named as the [origin of a result](origins.md) is lent instead. A method always borrows its read receiver. For a type parameter, its [bounds](../generics/capabilities.md) determine the available copies.
