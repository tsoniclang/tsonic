---
title: "Interface values"
description: "A value of an interface type holds an instance of a class that implements it. The caller can use the interface without knowing which class supplied the value."
spec: ["GENERICS.md", "OWNERSHIP.md", "lld/05-generics.md"]
---

## Choose an implementation at run time

Write the interface name as the result type. A single call to `price` can run either implementation.

```ts {file="delivery.ts" call='[delivery(false),delivery(true)]' gives='[0,350]'}
interface Shipping { price(): int32; }
class Pickup implements Shipping {
    price(): int32 { return 0; }
}
class Courier implements Shipping {
    price(): int32 { return 350; }
}

function service(home: boolean): Shipping {
    if (home) return new Courier();
    return new Pickup();
}

export function delivery(home: boolean): int32 {
    const chosen = service(home);
    return chosen.price();
}
```

An unannotated `const chosen = new Pickup()` keeps type `Pickup`. The compiler never searches unrelated classes for a common interface. Write `Shipping` wherever you want to keep the choice open, including a field, an input or an element of a list.

## Keep different services together

Each element below has the same interface type. Each call still uses the implementation belonging to that element.

```ts {file="services.ts" call='total()' gives='500'}
interface Service { fee(): int32; }
class Packing implements Service {
    fee(): int32 { return 150; }
}
class Delivery implements Service {
    fee(): int32 { return 350; }
}

export function total(): int32 {
    const extras: Service[] = [new Packing(), new Delivery()];
    let cents = 0;
    for (const extra of extras) cents += extra.fee();
    return cents;
}
```

Build the list with the expected element type. A list already typed `Packing[]` cannot become a `Service[]` because the latter could also receive a delivery.

## Keep the interface visible in a union

An exact alternative takes priority. Without an exact alternative, a class can supply one uniquely matching interface. A test then sees that interface. It cannot recover the hidden class.

```ts {file="choice.ts" call='choice()' gives='"concrete, interface"'}
interface Pass { days(): int32; }
class Week implements Pass {
    days(): int32 { return 7; }
}

function kind(pass: Week | Pass): string {
    return is<Week>(pass) ? "concrete" : "interface";
}

export function choice(): string {
    const hidden: Pass = new Week();
    return kind(new Week()) + ", " + kind(hidden);
}
```

Where two interface alternatives fit, put the chosen one on a local first. A value already held through one interface cannot switch to another just because its class implements both.

## Replace the whole value

A writable input of type `mut<Pass>` could receive any other pass during the call. A variable that must always hold a `Week` cannot allow that.

```ts {file="wrong.ts" refused="ACCESS02"}
interface Pass { days(): int32; }
class Week implements Pass {
    days(): int32 { return 7; }
}

function renew(pass: mut<Pass>): void { pass = new Week(); }

export function renewPass(): void {
    let pass = new Week();
    renew(pass);
}
```

```errors
renew(pass);
      ^ ACCESS02 A mutable argument must match the storage type exactly.
```

Give the variable the interface type from the beginning.

```ts {file="renew.ts" call='days()' gives='7'}
interface Pass { days(): int32; }
class Day implements Pass {
    days(): int32 { return 1; }
}
class Week implements Pass {
    days(): int32 { return 7; }
}

function renew(pass: mut<Pass>): void { pass = new Week(); }

export function days(): int32 {
    let pass: Pass = new Day();
    renew(pass);
    return pass.days();
}
```

The hidden value keeps its ownership and cleanup rules. It may hold a borrow. When a result could borrow from several inputs, state its [origins](../ownership/origins.md). Interfaces that need the hidden class in a method signature work as [bounds](generic-interfaces.md) only.
