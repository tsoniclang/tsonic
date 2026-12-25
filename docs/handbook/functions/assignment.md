---
title: "Assignment and evaluation order"
description: "Assignment stores a value in a variable, field or element. The compiler finds the destination before evaluating what goes into it."
spec: ["LANGUAGE.md", "lld/02-functions.md", "lld/03-ownership.md"]
---

## Replace the current value

The previous value remains available to the right side. The replacement happens only when that side succeeds.

```ts {file="balance.ts" call='balance()' gives='125'}
export function balance(): int32 {
    let cents = 100;
    cents = cents + 25;
    return cents;
}
```

Assignment is a statement. Write separate statements for two updates. The forms `i++`, `++i`, `i--` and `--i` also stand alone and give no value.

## Evaluate a call from left to right

The expression that gives the receiver runs before the arguments. Each argument runs once, even when a function ignores the input.

```ts {file="tickets.ts" call='tickets()' gives='"41, 42"'}
function next(counter: mut<int32>): int32 {
    counter++;
    return counter;
}

function pair(first: int32, second: int32): string {
    return `${first}, ${second}`;
}

export function tickets(): string {
    let counter = 40;
    return pair(next(counter), next(counter));
}
```

## Resolve an index once

The index runs and the bounds check completes before the right side. A compound update reads the old value once. Here the first call changes `step` to one and the second call sees that change.

```ts {file="index.ts" call='steps()' gives='"12, 2"'}
function index(step: mut<int32>): uint32 {
    step++;
    return 0;
}

function amount(step: mut<int32>): int32 {
    step++;
    return step;
}

export function steps(): string {
    let values = [10, 20];
    let step = 0;
    values[index(step)] += amount(step);
    return `${values[0]}, ${step}`;
}
```

## Keep the destination stable

While a compound update is in progress you can read the destination. You cannot change it again or move it away. The following code tries to change `points` while adding to it.

```ts {file="conflict.ts" refused="ACCESS03"}
function bonus(points: mut<int32>): int32 {
    points++;
    return 5;
}

export function total(): int32 {
    let points = 10;
    points += bonus(points);
    return points;
}
```

```errors
points += bonus(points);
                ^ ACCESS03 Two parts of this statement use the same value, and one of them changes it or takes it away. Get this value in a statement before, and put it into a const.
```

Give the changes separate statements. The first call leaves 11 points and gives a bonus of 5.

```ts {file="separate.ts" call='total()' gives='16'}
function bonus(points: mut<int32>): int32 {
    points++;
    return 5;
}

export function total(): int32 {
    let points = 10;
    const extra = bonus(points);
    points += extra;
    return points;
}
```

A call that needs writable access also keeps each destination stable while evaluating later inputs. See [one change at a time](../ownership/places.md).

## Update only when needed

Use `??=` for absence, `&&=` for true and `||=` for false. The destination runs once. The right side runs only if its value will be stored.

```ts {file="settings.ts" call='result()' gives='"4 true"'}
export function result(): string {
    let count: int32 | null = null;
    count ??= 4;
    count ??= 7;
    let open = false;
    open ||= true;
    open &&= count === 4;
    return `${count} ${open}`;
}
```

A destination that cannot hold `null` gives `ASSIGN01` for `??=`. A missing map entry fails at the read. Test whether the key is present before inserting a new entry.
