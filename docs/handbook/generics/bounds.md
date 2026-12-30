---
title: "Bounds on type parameters"
description: "A bound states what the body may do with a type parameter. Write `extends` followed by an interface or another requirement."
spec: ["GENERICS.md"]
---

## Require a method

A parcel can be weighed if its class implements the required interface. The bound lets `grams` call the method on `T`.

```ts {file="parcel.ts" call='weight()' gives='750'}
interface Weighed { grams(): int32; }
class Parcel implements Weighed {
    grams(): int32 { return 750; }
}

function weightOf<T extends Weighed>(item: T): int32 {
    return item.grams();
}

export function weight(): int32 {
    return weightOf(new Parcel());
}
```

The compiler checks the requirement when it checks the body. At a call it checks the actual argument and uses the implementation from that class.

## Declare the relationship

A class with a method of the right name still needs `implements`. The error at the call identifies the missing requirement.

```ts {file="name.ts" refused="BOUND01"}
interface Weighed { grams(): int32; }
class Parcel {
    grams(): int32 { return 750; }
}

function weightOf<T extends Weighed>(item: T): int32 {
    return item.grams();
}

export function weight(): int32 {
    return weightOf(new Parcel());
}
```

```errors
return weightOf(new Parcel());
                ^ BOUND01 The supplied type does not meet its declared bound.
```

Add `implements Weighed` to `Parcel` as above. For public data without methods, use a [field bound](fields.md).

## Require two operations

Use `&` when the body needs every requirement. The class must satisfy both. An intersection here describes requirements on a parameter. It cannot be used as the type of a local variable.

```ts {file="both.ts" call='ticket()' gives='"tea 80"'}
interface Named { name(): string; }
interface Priced { cents(): int32; }

class Tea implements Named, Priced {
    name(): string { return "tea"; }
    cents(): int32 { return 80; }
}

function label<T extends Named & Priced>(item: T): string {
    return `${item.name()} ${item.cents()}`;
}

export function ticket(): string { return label(new Tea()); }
```

Two bounds may promise the same method. Compatible requirements give the caller one operation. If they disagree, a call must identify a unique declaration.

## Carry a requirement through another function

The outer function also needs the bound. Its own callers might supply a type the inner function cannot use.

```ts {file="outer.ts" refused="BOUND01"}
interface Priced { cents(): int32; }

function price<T extends Priced>(item: T): int32 {
    return item.cents();
}

function twice<U>(item: U): int32 {
    return price(item) * 2;
}
```

```errors
return price(item) * 2;
             ^ BOUND01 The supplied type does not meet its declared bound.
```

```ts {file="forward.ts" call='total()' gives='160'}
interface Priced { cents(): int32; }
class Tea implements Priced {
    cents(): int32 { return 80; }
}

function price<T extends Priced>(item: T): int32 {
    return item.cents();
}

function twice<U extends Priced>(item: U): int32 {
    return price(item) * 2;
}

export function total(): int32 { return twice(new Tea()); }
```

## Choose the kind of requirement

Use a [numeric bound](numbers.md) for a set of numeric types and a [capability](capabilities.md) for a permission such as copying. Separate [alternatives](conditions.md) with a vertical bar. An interface can also require a [static method or an operator](static-requirements.md). A bound alone adds no extra argument at run time. An [interface value](../types/interface-values.md) keeps the choice of implementation with the value.
