---
title: "Copies and copy permissions"
description: "A type determines whether assignment can copy its value. A class can opt into automatic copies or require the caller to write `clone`."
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

Declare `implements Copy` for a value such as a coordinate. Every field has to permit the same operation.

```ts {file="cell.ts" call='columns()' gives='"4 5"'}
import { Copy } from "lang:capabilities";

class Cell implements Copy {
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

With `Clone`, the caller can write `clone` to obtain a second value. A plain assignment that needs its own owner is refused.

```ts {file="backup.ts" refused="BODY04"}
import { Clone } from "lang:capabilities";

class Settings implements Clone {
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
              ^ BODY04 expected Copy found Settings This place needs a value of its own, and a value of this type is not copied by itself. Write move(…) to give it away, or copy(…) to keep it. A return does not do that by itself either.
```

Write the copy where you create the independent owner. Reading an input still needs no copy.

```ts {file="settings.ts" call='restore()' gives='80'}
import { Clone } from "lang:capabilities";

class Settings implements Clone {
    width: int32;
    constructor(width: int32) { this.width = width; }
}

export function restore(): int32 {
    const saved = new Settings(80);
    let current = saved.clone();
    current.width = 120;
    return saved.width;
}
```

A class with its own cleanup or required completion cannot request this operation. A stored exclusive borrow cannot be duplicated. A copy of a [read view](views.md) still depends on the original source.

## Define how to clone a value

A class that implements `Clone` can supply one public `[operators.clone]`
method. It borrows the original and returns a new owner of the same type.
Here each copy starts with a fresh visit count.

```ts {file="page.ts" call="visits()" gives="0"}
import { Clone } from "lang:capabilities";
import { operators } from "lang:arithmetic";

class Page implements Clone {
    title: string;
    hits: int32;
    constructor(title: string) { this.title = title; this.hits = 0; }
    [operators.clone](this: Page): Page { return new Page(this.title); }
}

export function visits(): int32 {
    let page = new Page("News");
    page.hits = 3;
    const edited = page.clone();
    return edited.hits;
}
```

`Copy` permits automatic duplication and implies `Clone`. It cannot run
a custom clone method. If a class already has an ordinary method named
`clone`, import `{ clone as duplicate }` from `"lang:ownership"` and
write `page.duplicate()` to select the language operation.

## Copy a view through a local name

A display stores a borrow of the current reading. Copying it through a short-lived local copies the borrow. The new display needs the reading to stay alive, even after the local has gone away.

```ts {file="display.ts" call='reading()' gives='18'}
import { Clone } from "lang:capabilities";

class Display implements Clone {
    value: borrow<int32>;
    constructor(current: int32) { this.value = current; }
}

export function reading(): int32 {
    const current = 18;
    const first = new Display(current);
    let second: Display;
    {
        const alias: borrow<Display> = first;
        second = alias.clone();
    }
    return second.value;
}
```

## Build a fresh list

A list cannot be copied with `clone`. A record or class containing one cannot use fieldwise copying either.

```ts {file="list.ts" refused="CAP04"}
export function length(): uint32 {
    const names: string[] = ["Min"];
    const more = names.clone();
    return more.len();
}
```

```errors
const more = names.clone();
                  ^ CAP04 The value does not support the requested copy.
```

When elements permit automatic copying, a spread makes the work of building a new list visible.

```ts {file="spread.ts" call='length()' gives='"1 and 2"'}
export function length(): string {
    const names: string[] = ["Min"];
    let more = [...names];
    more.push("Ali");
    return `${names.len()} and ${more.len()}`;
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

An input named as the [origin of a result](origins.md) is lent instead. The signature used for the call decides this even through an interface or a function value. A method always borrows its read receiver. For a type parameter, its [bounds](../generics/capabilities.md) determine the available copies.

## Read an input before changing its source

A concrete `int32` input gets a copy. In a generic function the bound must promise that copy, even if every call in the program happens to supply a number.

```ts {file="open.ts" refused="ACCESS03"}
function store<T>(previous: T, target: mut<T>): void {}

function save<T>(value: mut<T>): void {
    store(value, value);
}
```

```errors
store(value, value);
             ^ ACCESS03 Two parts of this statement use the same value, and one of them changes it or takes it away.
```

Give `T` a bound that allows the first argument to be copied. The same operation then works for every allowed type.

```ts {file="snapshot.ts" call='save()' gives='9'}
import { Copy } from "lang:capabilities";

function store<T extends Copy>(
    previous: T,
    target: mut<T>
): void {
    target = previous;
}

function keep<T extends Copy>(value: mut<T>): void {
    store(value, value);
}

export function save(): int32 {
    let value = 9;
    keep(value);
    return value;
}
```
