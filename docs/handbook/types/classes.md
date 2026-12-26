---
title: "Classes and constructors"
description: "Declare a class when a value has its own operations or must stay distinct from other types with the same fields. A constructor sets the fields of each new value."
spec: ["LANGUAGE.md", "lld/01-source-to-signatures.md", "OWNERSHIP.md"]
---

## Build a value with `new`

Declare each field with its type. Inside the constructor, `this` refers to the value being built. The argument `width` and the field `this.width` are different places.

```ts {file="floor.ts" call='tiles()' gives='24'}
class Floor {
    width: int32;
    depth: int32;

    constructor(width: int32, depth: int32) {
        this.width = width;
        this.depth = depth;
    }

    area(): int32 {
        return this.width * this.depth;
    }
}

export function tiles(): int32 {
    const floor = new Floor(6, 4);
    return floor.area();
}
```

Fields are public by default. You can read `floor.width` with a dot or use a [pattern](../functions/destructuring.md) to read several fields. For a value with fields alone, a [record](records.md) often suffices.

## Set every field

Each successful path through a constructor must give every field a value. A field declaration has no initializer. Here an ordinary order would have no delivery charge.

```ts {file="missing.ts" refused="FIELD01"}
class Order {
    fee: int32;
    constructor(urgent: boolean) {
        if (urgent) { this.fee = 500; }
    }
}
```

```errors
}
^ FIELD01 Initialize every field on each successful constructor path.
```

Give both cases a value. Once a field has a value you can use it to compute another one.

```ts {file="fee.ts" call='invoice()' gives='2000'}
class Order {
    fee: int32;
    total: int32;

    constructor(price: int32, urgent: boolean) {
        this.fee = urgent ? 500 : 0;
        this.total = price + this.fee;
    }
}

export function invoice(): int32 {
    return new Order(2000, false).total;
}
```

A method can read the whole object. Calling one before initialization finishes, or passing `this` to a function then, would expose missing fields.

```ts {file="early.ts" refused="FIELD03 FIELD01"}
class Order {
    total: int32;
    constructor() { this.total = this.minimum(); }
    minimum(): int32 { return 100; }
}
```

```errors
constructor() { this.total = this.minimum(); }
                             ^ FIELD03 The receiver is unavailable or would escape before initialization.
constructor() { this.total = this.minimum(); }
                                             ^ FIELD01 Initialize every field on each successful constructor path.
```

Put a calculation that needs no instance in a [static function](methods.md). The constructor itself must leave `this` with the caller. It cannot move it away.

## Keep a list in the class

An input marked `owned` gives the constructor ownership. Use `move` to transfer the list into its field. An ordinary read input would leave ownership with the caller.

```ts {file="manifest.ts" call='passengers()' gives='2'}
class Manifest {
    names: string[];
    constructor(names: owned<string[]>) {
        this.names = move(names);
    }
}

export function passengers(): uint32 {
    const trip = new Manifest(["Ida", "Raj"]);
    return trip.names.count;
}
```

## Use a class with no fields

A class with no fields and no written constructor gets an empty constructor. A class with [several constructors](constructors.md) gets only the ones you declare.

```ts {file="stamp.ts" call='letter()' gives='85'}
class Stamp {
    cents(): int32 { return 85; }
}

export function letter(): int32 {
    return new Stamp().cents();
}
```

## Keep similar values distinct

In TypeScript two classes with identical public fields can often be exchanged. Here two independent declarations define different types.

```ts {file="units.ts" refused="CALL03"}
class Metres {
    value: int32;
    constructor(n: int32) { this.value = n; }
}
class Seconds {
    value: int32;
    constructor(n: int32) { this.value = n; }
}

function distance(length: Metres): int32 { return length.value; }

export function trip(): int32 {
    return distance(new Seconds(30));
}
```

```errors
return distance(new Seconds(30));
                ^ CALL03 expected Metres found Seconds The argument does not match its parameter.
```

Pass `new Metres(30)` for a length. To share an operation across classes, declare an [interface](interfaces.md).

## Run a box office

A show has a capacity, a price and a changing number of seats. A method can keep the seat count valid by checking a booking before making a change. A rejected request leaves the seats available to the next caller.

```ts {file="box-office.ts" call="matinee()" gives='"1800 cents, 2 seats left"'}
class Show {
    private available: int32;
    readonly cents: int32;

    constructor(seats: int32, cents: int32) {
        this.available = seats;
        this.cents = cents;
    }

    book(this: mut<this>, seats: int32): int32 {
        if (seats <= 0 || seats > this.available) {
            return 0;
        }
        this.available -= seats;
        return seats * this.cents;
    }

    remaining(): int32 {
        return this.available;
    }
}

export function matinee(): string {
    let show = new Show(5, 600);
    const sold = show.book(3);
    const rejected = show.book(4);
    const income = sold + rejected;
    return `${income} cents, ${show.remaining()} seats left`;
}
```

Only `book` changes the receiver, the instance on which a method runs. See [methods](methods.md) for the meaning of `mut<this>` and [private fields](members.md) for the access check.
