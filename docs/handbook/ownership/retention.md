---
title: "Storing and returning functions"
description: "A callback can run after the function that created it returns. The caller must know which outside values a returned function still needs."
spec: ["lld/06-closures.md", "OWNERSHIP.md", "lld/03-ownership.md"]
---

## Return a reader

A returned arrow can borrow an input of its creator. The single input here is the [origin](origins.md), the value that must remain available until the last call.

```ts {file="reader.ts" call='amount()' gives='60'}
class Rate {
    cents: int32;
    constructor(cents: int32) { this.cents = cents; }
}

function price(rate: Rate): (units: int32) => int32 {
    return units => units * rate.cents;
}

export function amount(): int32 {
    const rate = new Rate(20);
    const quote = price(rate);
    return quote(3);
}
```

## Name several sources

The sources that keep a returned function alive describe its captures. A borrow returned by a later call of that function has its own origins.

A result can depend on more than one input. The signature below tells the caller to keep both prices available for the returned calculation.

```ts {file="two.ts" call='total()' gives='23'}
function quote(
    rate: int32,
    fee: int32
): origins<(n: int32) => int32, rate | fee> {
    return n => n * rate + fee;
}

export function total(): int32 {
    const price = 10;
    const packing = 3;
    const cost = quote(price, packing);
    return cost(2);
}
```

## Carry the data with the function

A borrowed local would disappear at return. A moving arrow can instead keep its own copy of the data. Taking owned inputs also makes the independence clear to callers.

```ts {file="independent.ts" call='total()' gives='35'}
function quote(
    rate: owned<int32>,
    fee: owned<int32>
): (n: int32) => int32 {
    return move((n: int32) => n * rate + fee);
}

export function total(): int32 {
    const cost = quote(10, 5);
    return cost(3);
}
```

## Register a callback for later

A method can keep a callback in a list. That makes a borrow of an input unsafe to keep. The compiler points at the argument that carries the borrow.

```ts {file="save.ts" refused="ORIGIN02"}
class Notices {
    all: (() => string)[];
    constructor() { this.all = []; }
    add(this: mut<this>, message: owned<() => string>): void {
        this.all.push(move(message));
    }
}

export function register(name: string): void {
    let notices = new Notices();
    notices.add(() => name);
}
```

```errors
notices.add(() => name);
            ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

The access `owned` gives the method the function itself. It makes no copy of the function's borrowed data. Make the callback independent at creation.

```ts {file="keep.ts" call='greet()' gives='"Hello Mira"'}
class Notices {
    all: (() => string)[];
    constructor() { this.all = []; }
    add(this: mut<this>, message: owned<() => string>): void {
        this.all.push(move(message));
    }
    first(): string { return this.all[0](); }
}

export function greet(): string {
    let notices = new Notices();
    const name = "Mira";
    notices.add(move(() => "Hello " + name));
    return notices.first();
}
```

The same lifetime check applies to an interface value or a generic value that the function keeps through an input it can change. These types can hide borrowed data.

## Call without storing

A helper that calls a callback immediately and keeps nothing can borrow a local. The distinction follows the work the helper does, including calls it makes to other functions.

```ts {file="now.ts" call='greet()' gives='"Hello Lee"'}
function render(message: () => string): string {
    return "Hello " + message();
}

export function greet(): string {
    const name = "Lee";
    return render(() => name);
}
```

Fields of reference objects, shared storage and work that can suspend require independent data. A callback that [changes its captures](closures.md#change-a-capture) also needs exclusive access and cannot be returned as an ordinary function value.
