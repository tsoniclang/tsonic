---
title: "Public fields as a bound"
description: "A record type used as a bound describes the public fields a function needs. A caller may supply additional fields."
spec: ["LANGUAGE.md", "GENERICS.md"]
---

## Read a field from several record types

An ordinary record parameter requires exactly its declared fields. A type parameter with a field bound keeps the caller's entire type.

```ts {file="code.ts" call='codes()' gives='"T4 M9"'}
function code<T extends { id: string }>(item: T): string {
    return item.id;
}

export function codes(): string {
    const tea = { id: "T4", grams: 100 };
    const milk = { id: "M9", litres: 2 };
    return code(tea) + " " + code(milk);
}
```

## Include a class

A public `readonly` field qualifies. A private field, method or static constant cannot supply the field. Each alternative in a union must meet the bound.

```ts {file="train.ts" call='platform()' gives='7'}
class Train {
    readonly track: int32;
    constructor(track: int32) { this.track = track; }
}

function track<T extends { track: int32 }>(service: T): int32 {
    return service.track;
}

export function platform(): int32 { return track(new Train(7)); }
```

## Match nested types exactly

Extra fields are allowed on the outside. The type of each required field has to match in full. Here the inner record also has a street, which changes the type of `address`.

```ts {file="nested.ts" refused="BOUND01"}
function city<T extends { address: { city: string } }>(order: T): string {
    return order.address.city;
}

export function destination(): string {
    const order = { address: { city: "Pune", street: "Hill Road" } };
    return city(order);
}
```

```errors
return city(order);
            ^ BOUND01 The supplied type does not meet its declared bound.
```

Ask for the field on the address itself. Passing the address as the argument puts the extra street field at the level where the bound permits it.

```ts {file="address.ts" call='destination()' gives='"Pune"'}
function city<T extends { city: string }>(address: T): string {
    return address.city;
}

export function destination(): string {
    const order = { address: { city: "Pune", street: "Hill Road" } };
    return city(order.address);
}
```

## Use a second parameter in the bound

The field type can come from another type argument. The field does not supply that argument by itself. Here `expected` gives the compiler `U`.

```ts {file="item.ts" call='size()' gives='4'}
function larger<U extends int32 | float64, T extends { size: U }>(
    item: T, expected: U
): U {
    return item.size > expected ? item.size : expected;
}

export function size(): int32 {
    return larger({ size: 4, label: "M" }, 3);
}
```

## Test for an optional capability of the input

An inventory can contain items sold by weight and items sold by count. When no field is required of every caller, use `has`. Each application gives its own answer. The same test works for [other conditions](conditions.md#test-a-condition-inside-a-function).

```ts {file="weight.ts" call='units()' gives='"g and pieces"'}
import { has } from "lang:comptime";

function unit<T>(item: T): string {
    return has<{ grams: int32 }>(item) ? "g" : "pieces";
}

export function units(): string {
    return unit({ grams: 250 }) + " and " + unit({ count: 2 });
}
```

## Keep the access read-only

Even `mut<T>` does not promise that the particular field is writable. The type might have a read-only field. It could also have cleanup that needs the field.

```ts {file="write.ts" refused="FIELD06"}
function rename<T extends { name: string }>(item: mut<T>): void {
    item.name = "tea";
}
```

```errors
item.name = "tea";
^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

Here the input already permits changes. The bound promises only a read of `name`. Use a concrete writable record or require an [interface method](bounds.md) for the change. A field bound allows reading, lending for reading, copying when permitted and destructuring a borrowed value. It cannot allow taking a field or dismantling an owner.
