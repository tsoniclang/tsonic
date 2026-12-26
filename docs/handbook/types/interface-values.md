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
    if (home) { return new Courier(); }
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
    for (const extra of extras) {
        cents += extra.fee();
    }
    return cents;
}
```

Build the list with the expected element type. A list already typed `Packing[]` cannot become a `Service[]` because the latter could also receive a delivery.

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

The hidden value keeps its ownership and cleanup rules. It may hold a borrow. When a result could borrow from several inputs, state its [origins](../ownership/origins.md). Interfaces that need the hidden class in a method signature work as [bounds](generic-interfaces.md) only. A bound states which operations a type must provide.

## Pass the same interface on

A function with an interface bound can take a value already stored under that interface. The same method runs again. Another interface with identical methods would require a separate claim on the concrete class.

```ts {file="forward.ts" call='charge()' gives='75'}
interface Rate { cents(): int32; }

class Local implements Rate {
    cents(): int32 { return 75; }
}

function read<T extends Rate>(rate: T): int32 {
    return rate.cents();
}

export function charge(): int32 {
    const rate: Rate = new Local();
    return read<Rate>(rate);
}
```

## Apply discounts in order

Each entry in this list holds a different kind of discount. A fixed reduction of 100 cents brings the price down to 900. The membership discount then takes a tenth of that amount.

```ts {file="discounts.ts" call="total()" gives="810"}
interface Discount {
    apply(cents: int32): int32;
}

class Coupon implements Discount {
    amount: int32;
    constructor(amount: int32) { this.amount = amount; }

    apply(cents: int32): int32 {
        if (cents < this.amount) { return 0; }
        return cents - this.amount;
    }
}

class Member implements Discount {
    apply(cents: int32): int32 {
        return cents - cents / 10;
    }
}

export function total(): int32 {
    const offers: Discount[] = [new Coupon(100), new Member()];
    let price = 1000;
    for (const offer of offers) {
        price = offer.apply(price);
    }
    return price;
}
```

## Keep the interface visible in a union

Each possible type in a [union](unions.md) is an alternative. Here `Week` and `Pass` are the two alternatives. A new `Week` enters as a `Week` because that type matches exactly. When the variable `hidden` already holds a `Pass`, the test sees a `Pass` and cannot recover its hidden class.

```ts {file="choice.ts" call="choice()" gives='"concrete, interface, pass"'}
interface Pass { days(): int32; }
class Week implements Pass {
    days(): int32 { return 7; }
}

function kind(pass: Week | Pass): string {
    return is<Week>(pass) ? "concrete" : "interface";
}

function sold(pass: Pass | null): string {
    return pass === null ? "empty" : "pass";
}

export function choice(): string {
    const hidden: Pass = new Week();
    return kind(new Week()) + ", " +
        kind(hidden) + ", " + sold(new Week());
}
```

The last call can only put the week into `Pass`, since `null` is the other choice. If two interfaces fit, give the variable your chosen interface type first, as with `hidden`. An existing union keeps its alternatives. To deliver each class to a different interface, test the alternatives and handle them separately.
