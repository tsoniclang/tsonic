---
title: "Type patterns and public fields"
description: "Use `is` to test the type of a value. Use `has` when several possible types have fields you want to read."
spec: ["lld/20-records-and-patterns.md", "lld/04-unions.md", "VALUES.md"]
---

## Match an exact type

An `is` test compares the active member of the union with the type between angle brackets. A record with extra fields is a different member.

```ts {file="single.ts" call='single()' gives='false'}
type Ticket = { code: string } | { code: string, seat: int32 };

function openSeating(ticket: Ticket): boolean {
    return is<{ code: string }>(ticket);
}

export function single(): boolean {
    return openSeating({ code: "M", seat: 9 });
}
```

## Ask for at least these fields

A `has` test asks for public fields of the exact types written. A `readonly` field counts. A private field, a method and a static constant do not.

```ts {file="weight.ts" call='weight()' gives='3'}
import { has } from "lang:comptime";

type Load = { kg: int32, name: string } | { kg: int32 } | string;

function weigh(load: Load): int32 {
    if (has<{ kg: int32 }>(load)) {
        return load.kg;
    }
    return 0;
}

export function weight(): int32 {
    return weigh({ kg: 3, name: "rice" });
}
```

The compiler determines which members fit. It never searches an arbitrary object at run time. Even inside a class a private field stays outside the set of public fields.

## Read a field all members have

If all remaining types have the field, read it directly. A `has` test with only one possible answer is an error, whether it always succeeds or always fails.

```ts {file="always.ts" refused="SHAPE01"}
import { has } from "lang:comptime";

type Order = { id: int32 } | { id: int32, paid: boolean };

function number(order: Order): int32 {
    if (has<{ id: int32 }>(order)) {
        return order.id;
    }
    return 0;
}
```

```errors
if (has<{ id: int32 }>(order)) {
        ^ SHAPE01 "Always" The answer of this has is known: no member of the value has these fields, or every member has them.
```

```ts {file="direct.ts" call='orderNumber()' gives='73'}
type Order = { id: int32 } | { id: int32, paid: boolean };

function number(order: Order): int32 {
    return order.id;
}

export function orderNumber(): int32 {
    return number({ id: 73, paid: true });
}
```

An `is` or `=== null` test can have a known answer. The expression still runs once. In a [generic function](../generics/fields.md) the answer may depend on the type argument.

## Match a family of types

Write `_` in place of a complete type argument you do not need to distinguish. Here both kinds of parcel have arrived. They still carry different contents.

```ts {file="parcel.ts" call='arrived()' gives='true'}
class Parcel<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}

function delivered(value: Parcel<string> | Parcel<int32> | null): boolean {
    return is<Parcel<_>>(value);
}

export function arrived(): boolean {
    return delivered(new Parcel<int32>(8));
}
```

The wildcard belongs inside a type application. It never supplies a type for a new variable. For example, `Parcel<int32 | string>` is one exact application and does not match `Parcel<int32>`.

A wildcard matches any argument. An argument written as `int32 | string` instead asks for exactly that union inside the application. A box containing only integers has a different type.

## Combine patterns

A union at the top of a pattern matches any of the alternatives. Nested applications can use wildcards too.

```ts {file="box.ts" call='boxed()' gives='true'}
class Box<T> {}
type Shipment = Box<Box<string>> | Box<int32> | string | null;

function packed(value: Shipment): boolean {
    return is<Box<Box<_>> | Box<int32>>(value);
}

export function boxed(): boolean {
    return packed(new Box<Box<string>>());
}
```

## Match the types supplied by a caller

The caller can supply a union as one argument. The test matches every member of that union. In the second call, `int32` already belongs to `T`, so 42 takes the first branch.

```ts {file="match.ts" call='labels()' gives='"code, other"'}
function label<T>(id: T | int32): string {
    if (is<T>(id)) { return "other"; }
    return "code";
}

export function labels(): string {
    const text = label<string | boolean>(42);
    const shared = label<string | int32>(42);
    return text + ", " + shared;
}
```

Both `is` and `has` evaluate the operand once. To use the result of the test later, check a [place that stays the same](unions.md#check-the-value-you-will-use).
