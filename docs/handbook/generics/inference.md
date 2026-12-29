---
title: "Inference and default types"
description: "A function call can get its type arguments from the supplied values. Classes, interfaces and aliases can give their last type parameters defaults."
spec: ["GENERICS.md", "lld/05-generics.md", "lld/01-source-to-signatures.md"]
---

## Start with a known input

An integer literal can wait for another argument to establish the type. A value that already has a type keeps it.

```ts {file="price.ts" call='price()' gives='7'}
function add<T extends int16 | int32>(left: T, right: T): T {
    return left + right;
}

export function price(): int16 {
    const base: int16 = 5;
    return add(2, base);
}
```

Occurrences of the same parameter must agree. When only bare numbers are available, inference uses their ordinary default types. An array literal can wait for a list, fixed array or slice parameter.

When the element type is open, the first element with an established type can fix it. Here the first literal waits for `last`. Without a collection type to aim for, an array literal supplies a fixed array. The operand of a class operator also starts as a fixed array.

```ts {file="batch.ts" call='count()' gives='11'}
function first<T extends uint16 | uint32>(values: T[]): T {
    return values[0];
}

export function count(): uint16 {
    const last: uint16 = 12;
    return first([11, last]);
}
```

## Supply an argument the inputs cannot give

A desired result type alone cannot select the type argument. An empty container has no elements from which to infer it.

```ts {file="empty.ts" refused="CALL06"}
function empty<T>(): T[] { return []; }

export function names(): string[] {
    return empty();
}
```

```errors
return empty();
       ^ CALL06 The type arguments cannot be worked out from this call, or two inputs contradict each other. Nothing here says what the type parameter is. Write it in the call, as in make<int32>() or new Box<int32>().
```

Write the missing type on the call.

```ts {file="known.ts" call='count()' gives='0'}
function empty<T>(): T[] { return []; }

export function count(): uint32 {
    const names = empty<string>();
    return names.len();
}
```

## Supply the first argument and infer the rest

The category here describes the unit being counted. The input list gives its element type. Only the category must be written.

```ts {file="unit.ts" call='count()' gives='2'}
class Page {}
class Count<Unit> {
    number: uint32;
    constructor(n: uint32) { this.number = n; }
}

function measure<Unit, Item>(items: Item[]): Count<Unit> {
    return new Count<Unit>(items.len());
}

export function count(): uint32 {
    const pages = measure<Page>(["first", "second"]);
    return pages.number;
}
```

## Use a default that depends on an earlier argument

A default fills in an omitted trailing argument. Here the second type matches the first unless two types are written.

```ts {file="pair.ts" call='pair()' gives='"3 5"'}
type Range<A, B = A> = { first: A, last: B };

export function pair(): string {
    const pages: Range<int32> = { first: 3, last: 5 };
    return `${pages.first} ${pages.last}`;
}
```

Defaults use names visible at the declaration. They must satisfy their bounds for every permitted earlier argument. A later parameter cannot supply an earlier default. Functions, methods and type constructor parameters have no defaults.

## Omit a type and a size

The default on the interface fixes its result type. The alias supplies both the kind of reading and the number of positions. A caller can replace the first argument and keep the default size.

```ts {file="readings.ts" call='sum()' gives='42'}
import { comptime } from "lang:comptime";

interface Sensor<T = int32> { read(): T; }
type Pair<T = int32, N extends comptime<uint32> = 2> = T[N];

class Meter implements Sensor {
    read(): int32 { return 21; }
}

export function sum(): int32 {
    const sensor = new Meter();
    const readings: Pair = [sensor.read(), sensor.read()];
    return readings[0] + readings[1];
}
```

## Choose a class before construction

When every parameter has a default the class name alone supplies them all. Constructor inputs do not override the defaults.

```ts {file="wrong.ts" refused="CALL03"}
class Reading<T = int32> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
}

export function read(): void {
    const reading = new Reading("low");
}
```

```errors
const reading = new Reading("low");
                            ^ CALL03 expected int32 found string The argument does not match its parameter.
```

Write the type argument on `new` for the text reading. The numeric one uses the default.

```ts {file="explicit.ts" call='read()' gives='"4 low"'}
class Reading<T = int32> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
}

export function read(): string {
    const number = new Reading(4);
    const level = new Reading<string>("low");
    return `${number.value} ${level.value}`;
}
```

## Avoid a circular default

A default cannot depend on itself through another omitted argument. The message mentions an alias. Here the cycle comes from the default on `Report`. Supply all arguments where the declaration refers to itself.

```ts {file="cycle.ts" refused="BIND03"}
class Report<T = Report> {}
```

```errors
class Report<T = Report> {}
                 ^ BIND03 Expanding this type alias leads back to its own definition.
```

```ts {file="closed.ts" call='valid()' gives='true'}
class Report<T = Report<int32>> {}

export function valid(): boolean {
    const report = new Report();
    return is<Report<Report<int32>>>(report);
}
```

A wildcard in a [type pattern](../types/patterns.md) means any argument, never a default. When a pattern contains a wildcard, write every argument.

## Transform the result of a search

A helper can accept a list, a test and a calculation. The list fixes the element type before the compiler looks at either arrow. The last arrow supplies the type of the values to collect.

```ts {file="shelf.ts" call="report()" gives='"pear, tea"'}
type Product = { name: string, count: int32 };

function select<T, R>(
    items: T[],
    keep: (item: T) => boolean,
    read: (item: T) => R
): origins<R[], items | keep | read> {
    let results: R[] = [];
    for (const item of items) {
        if (keep(item)) { results.push(read(item)); }
    }
    return move(results);
}

export function report(): string {
    const shelf: Product[] = [
        { name: "pear", count: 8 },
        { name: "milk", count: 0 },
        { name: "tea", count: 3 }
    ];
    const names = select(
        shelf,
        product => product.count > 0,
        product => product.name
    );
    return names.join(", ");
}
```

Here `T` becomes `Product` and `R` becomes `string`. The [origins](../ownership/origins.md) allow for other calls where a result contains a borrow.
