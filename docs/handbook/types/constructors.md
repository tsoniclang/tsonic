---
title: "Several constructors"
description: "Give a class several ways to build a complete value. The arguments after `new` select one constructor."
spec: ["GENERICS.md", "LANGUAGE.md", "lld/05-generics.md", "lld/17-arrays.md"]
---

## Accept different numbers of inputs

A duration can start as a number of minutes or as hours and minutes. Both constructors store the same unit.

```ts {file="trip.ts" call='trip()' gives='105'}
class Duration {
    readonly minutes: int32;

    constructor(minutes: int32) {
        this.minutes = minutes;
    }

    constructor(hours: int32, minutes: int32) {
        this.minutes = hours * 60 + minutes;
    }
}

export function trip(): int32 {
    const ride = new Duration(1, 30);
    const walk = new Duration(15);
    return ride.minutes + walk.minutes;
}
```

Each constructor has its own body. You can also distinguish constructors by input types. The [rules for choosing an overload](../functions/selection.md) include inputs for [remaining arguments](../functions/rest.md).

## Share a calculation

One constructor cannot call another. Move their common work to a function and set the fields in each body.

```ts {file="credit.ts" call='credit()' gives='0'}
function floorAtZero(cents: int32): int32 {
    return cents < 0 ? 0 : cents;
}

class Balance {
    cents: int32;
    constructor(amount: int32) {
        this.cents = floorAtZero(amount);
    }
    constructor(receipt: { paid: int32, due: int32 }) {
        this.cents = floorAtZero(receipt.paid - receipt.due);
    }
}

export function credit(): int32 {
    return new Balance({ paid: 100, due: 180 }).cents;
}
```

## Make a choice explicit

Both constructors here take one `int32`. The compiler reports a duplicate declaration of the constructor, even though the inputs have different names.

```ts {file="same.ts" refused="BIND01"}
class Duration {
    minutes: int32;
    constructor(minutes: int32) { this.minutes = minutes; }
    constructor(hours: int32) { this.minutes = hours * 60; }
}
```

```errors
constructor(hours: int32) { this.minutes = hours * 60; }
^ BIND01 This name is already declared in the same scope, or one assignment writes this place twice.
```

Give one operation a name. A static function can use a private constructor. Outside the class only the public choices take part in selection.

```ts {file="hours.ts" call='minutes()' gives='120'}
class Duration {
    minutes: int32;
    private constructor(minutes: int32) { this.minutes = minutes; }

    static hours(count: int32): Duration {
        return new Duration(count * 60);
    }
}

export function minutes(): int32 {
    return Duration.hours(2).minutes;
}
```

## Supply a visible constructor

When all constructors are private, an outside caller cannot build an instance with `new`.

```ts {file="private.ts" refused="FIELD02"}
class Ticket {
    private constructor() {}
}

export function ticket(): Ticket {
    return new Ticket();
}
```

```errors
return new Ticket();
           ^ FIELD02 This member or constructor is inaccessible here.
```

Expose a static function as above, or make the constructor public. An empty constructor exists only if you write it or the class has neither fields nor constructors.

## Fix the class type before the call

A constructor has no type parameters of its own. The arguments written on the class and its defaults determine the type before the compiler considers the inputs.

```ts {file="typed.ts" call='reading()' gives='3.5'}
class Reading<T = int32> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
}

export function reading(): float64 {
    return new Reading<float64>(3.5).value;
}
```

Leaving out `<float64>` would select `Reading<int32>`. See [generic classes](../generics/classes.md).
