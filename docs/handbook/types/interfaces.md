---
title: "Interfaces"
description: "An interface lists operations a caller can rely on. A class declares which interfaces it implements and supplies the methods."
spec: ["GENERICS.md", "LANGUAGE.md", "lld/05-generics.md"]
---

## Declare a requirement

Write the name of each instance method, its inputs and its result. The class provides a public method with a body. Parameter names may differ.

```ts {file="fare.ts" call='fare()' gives='150'}
interface Fare {
    cents(stops: int32): int32;
}

class Local implements Fare {
    cents(count: int32): int32 { return count * 50; }
}

function trip(fare: Fare): int32 {
    return fare.cents(3);
}

export function fare(): int32 {
    return trip(new Local());
}
```

Unlike a TypeScript interface, this one requires the class to name it explicitly. The same method alone is insufficient.

```ts {file="missing.ts" refused="CALL03"}
interface Fare { cents(stops: int32): int32; }
class Local {
    cents(count: int32): int32 { return count * 50; }
}

function trip(fare: Fare): int32 { return fare.cents(3); }

export function fare(): int32 {
    return trip(new Local());
}
```

```errors
return trip(new Local());
            ^ CALL03 expected Fare found Local The argument does not match its parameter.
```

Add `implements Fare` as in the first example. The compiler checks the claim even if nobody calls the method.

## Match the whole signature

The name, input count, types and result must agree. Here the class expects a text code where any caller of `Fare` can give a number.

```ts {file="wrong.ts" refused="IMPL02"}
interface Fare { cents(stops: int32): int32; }
class Local implements Fare {
    cents(code: string): int32 { return 50; }
}
```

```errors
cents(code: string): int32 { return 50; }
^ IMPL02 The implementation signature does not match the interface requirement.
```

The access modes, [origins](../ownership/origins.md) and guarantees on return must agree too. If the interface takes [remaining arguments](../functions/rest.md), so must the implementation.

## Permit a change

The receiver is the value before the dot in a method call. When a method changes that value, both declarations say so. The caller supplies a writable receiver.

```ts {file="meter.ts" call='used()' gives='3'}
interface Meter {
    add(this: mut<this>, units: int32): void;
    total(): int32;
}

class Water implements Meter {
    litres: int32;
    constructor() { this.litres = 0; }
    add(this: mut<this>, n: int32): void { this.litres += n; }
    total(): int32 { return this.litres; }
}

export function used(): int32 {
    let meter: Meter = new Water();
    meter.add(3);
    return meter.total();
}
```

## Implement several interfaces

Separate the names with commas. A generic function can ask for both operations using `&` in a [bound](../generics/bounds.md).

```ts {file="bill.ts" call='bill()' gives='"tram 90"'}
interface Named { name(): string; }
interface Priced { price(): int32; }

class Tram implements Named, Priced {
    name(): string { return "tram"; }
    price(): int32 { return 90; }
}

function label<T extends Named & Priced>(item: T): string {
    return `${item.name()} ${item.price()}`;
}

export function bill(): string {
    return label(new Tram());
}
```

An interface has one requirement per method name. Leave fields, constructors, static functions and implementations in the class. To require fields directly, use a [field bound](../generics/fields.md). For a choice made at run time use an [interface value](interface-values.md).

## Quote a hotel stay

A hotel offers a flat rate or a fee for each night. Both classes promise the same operation. A booking form can calculate the bill without checking which rate the customer chose.

```ts {file="hotel.ts" call="quote()" gives='"13500 or 12000"'}
interface Rate {
    bill(nights: int32): int32;
}

class Nightly implements Rate {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }

    bill(nights: int32): int32 {
        return nights * this.cents;
    }
}

class Weekend implements Rate {
    bill(nights: int32): int32 {
        if (nights <= 3) { return 12000; }
        return 12000 + (nights - 3) * 4500;
    }
}

function stay(rate: Rate): int32 {
    return rate.bill(3);
}

export function quote(): string {
    const regular = stay(new Nightly(4500));
    const special = stay(new Weekend());
    return `${regular} or ${special}`;
}
```
