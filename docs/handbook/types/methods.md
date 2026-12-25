---
title: "Methods and static functions"
description: "A method works on the value before the dot. A static function belongs to the class and needs no instance."
spec: ["LANGUAGE.md", "OWNERSHIP.md", "lld/02-functions.md"]
---

## Read the receiver

The value before the dot is called the receiver. Inside the method `this` names it. A method can read it by default.

```ts {file="interval.ts" call='duration()' gives='45'}
class Meeting {
    start: int32;
    end: int32;
    constructor(start: int32, end: int32) {
        this.start = start;
        this.end = end;
    }

    minutes(): int32 { return this.end - this.start; }
}

export function duration(): int32 {
    const meeting = new Meeting(540, 585);
    return meeting.minutes();
}
```

## Keep the receiver with a callback

A method name alone does not remember which meeting it belongs to.

```ts {file="unbound.ts" refused="BODY05"}
class Meeting {
    minutes(): int32 { return 45; }
}

export function duration(): int32 {
    const meeting = new Meeting();
    const read = meeting.minutes;
    return read();
}
```

```errors
const read = meeting.minutes;
                     ^ BODY05 expected Callable This name cannot be a value here. Call the function, write new for a class, or name what the module contains.
```

An arrow can [capture](../ownership/closures.md) the meeting and make the call later.

```ts {file="callback.ts" call='duration()' gives='45'}
class Meeting {
    minutes(): int32 { return 45; }
}

export function duration(): int32 {
    const meeting = new Meeting();
    const read = () => meeting.minutes();
    return read();
}
```

## Let the caller see a change

A read receiver cannot change a field.

```ts {file="read.ts" refused="FIELD06"}
class Counter {
    count: int32;
    constructor() { this.count = 0; }
    add(n: int32): void { this.count += n; }
}
```

```errors
add(n: int32): void { this.count += n; }
                      ^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

Write `this: mut<this>` first. The inner `this` means the class type. In this example `this: mut<Counter>` means the same. Supply only the ordinary arguments inside the parentheses at the call.

```ts {file="count.ts" call='count()' gives='5'}
class Counter {
    count: int32;
    constructor() { this.count = 0; }

    add(this: mut<this>, n: int32): void {
        this.count += n;
    }
}

export function count(): int32 {
    let visits = new Counter();
    visits.add(2);
    visits.add(3);
    return visits.count;
}
```

The receiver must allow a change. A `const` binding or a path through a `readonly` field cannot provide that access.

## Consume the receiver

A method declared with `this: owned<this>` takes the value. A new value can go directly into the call. Transfer an existing owner with `move`.

```ts {file="close.ts" call='close()' gives='18'}
class Till {
    balance: int32;
    constructor(balance: int32) { this.balance = balance; }

    close(this: owned<this>): int32 {
        return this.balance;
    }
}

export function close(): int32 {
    const till = new Till(18);
    return move(till).close();
}
```

After the transfer the caller cannot read `till` again. See [reading, changing and taking](../ownership/ownership.md).

## Call a function on the class

Write `static` before the name. The function has no `this`. It can construct a new instance or return an unrelated value.

```ts {file="week.ts" call='fortnight()' gives='14'}
class Period {
    days: int32;
    constructor(days: int32) { this.days = days; }

    static weeks(count: int32): Period {
        return new Period(count * 7);
    }
}

export function fortnight(): int32 {
    return Period.weeks(2).days;
}
```

Call `Period.weeks` through the class, including inside another method. A static function of a [generic class](../generics/classes.md) must declare its own type parameters if it needs them.

## Evaluate a receiver once

The receiver runs before the arguments. Reading its fields for a later input can be useful when updating a value.

```ts {file="repeat.ts" call='double()' gives='12'}
class Score {
    points: int32;
    constructor(points: int32) { this.points = points; }
    add(this: mut<this>, amount: int32): void {
        this.points += amount;
    }
}

export function double(): int32 {
    let score = new Score(6);
    score.add(score.points);
    return score.points;
}
```

The input here is a copy. A second change to the same receiver during the call would conflict. See [overlapping access](../ownership/places.md).
