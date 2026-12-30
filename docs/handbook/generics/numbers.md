---
title: "Bounds of numeric types"
description: "A numeric bound lists the types a caller can choose for one calculation. Each call chooses one of them for the whole body."
spec: ["GENERICS.md", "VALUES.md"]
---

## Sum integers and decimals

The vertical bar separates permitted types. The zero, input elements and result all have the same type `T` in a call.

```ts {file="sum.ts" call='totals()' gives='"6 and 3.75"'}
function sum<T extends int32 | float64>(items: Slice<T>): T {
    let total: T = 0;
    for (const item of items) { total += item; }
    return total;
}

export function totals(): string {
    const pieces = sum([2, 4]);
    const kg = sum([1.25, 2.5]);
    return `${pieces} and ${kg}`;
}
```

A variable of type `int32 | float64` may hold either kind of number at run time. That union is not itself a permitted choice for `T`. A bound needs at least two distinct numeric types after expanding aliases. It cannot include text or be combined with another requirement.

## Make every literal fit

The compiler checks the definition for all permitted types. The decimal spelling `0.5` cannot represent an integer.

```ts {file="half.ts" refused="NUM01"}
function half<T extends int32 | float64>(value: T): T {
    return value * 0.5;
}
```

```errors
return value * 0.5;
               ^ NUM01 expected int32 found Float The numeric literal does not fit the required type.
```

An integer literal of `2` fits both types. Division follows the selected type, so integer and decimal results can differ.

```ts {file="divide.ts" call='halves()' gives='"2 and 2.5"'}
function half<T extends int32 | float64>(value: T): T {
    return value / 2;
}

export function halves(): string {
    return `${half(5)} and ${half(5.0)}`;
}
```

An ordinary variable of type `int32` cannot replace that literal in a generic body. Use a named numeric conversion such as `float64(value)` for a particular result type. There is no conversion named `T`.

For `T extends int32 | float64`, write `${float64(n)}` inside a template string because both choices fit `float64` exactly.

## Supply a nondefault type

A bound does not influence inference. A bare `3` normally gives `int32` even when that choice is outside the bound.

```ts {file="small.ts" refused="BOUND01"}
function double<T extends int8 | int16>(value: T): T {
    return value + value;
}

export function quantity(): int8 { return double(3); }
```

```errors
export function quantity(): int8 { return double(3); }
                                                 ^ BOUND01 The supplied type does not meet its declared bound.
```

```ts {file="typed.ts" call='quantity()' gives='6'}
function double<T extends int8 | int16>(value: T): T {
    return value + value;
}

export function quantity(): int8 { return double<int8>(3); }
```

## Use only shared operations

Both inputs of an arithmetic operation need the same type parameter. A shift uses a `uint32` count and must fit the smallest permitted width when known. Comparisons return booleans. Bit operations require integer types throughout the bound.

```ts {file="shift.ts" call='scale()' gives='12'}
function scaleUp<T extends int8 | int16>(value: T): T {
    return value << 1;
}

export function scale(): int16 {
    return scaleUp<int16>(6);
}
```

A shift by eight would be out of range for `int8`. Overflow, rounding and division by zero follow each chosen type. A checked calculation must support checking for all the choices.

## Forward a smaller set

A helper that handles all three widths below can handle either width of a small counter. In the other direction a caller could supply the missing width.

```ts {file="forward.ts" call='count()' gives='13'}
function advance<T extends uint8 | uint16 | uint32>(n: T): T {
    return n + 1;
}

function small<T extends uint8 | uint16>(n: T): T {
    return advance<T>(n);
}

export function count(): uint16 { return small<uint16>(12); }
```

Every choice is a copyable number with no borrow. It can cross a thread boundary. Arithmetic in the generic definition can fail if it can fail for any choice.

## Select one operation for the whole set

A call inside the generic body can use overloads that each accept one of the numbers. Every choice of the bound needs exactly one matching overload.

```ts {file="overloads.ts" call='[count(), weight()]' gives='["items", "kg"]'}
function print(n: int32): string { return "items"; }
function print(n: float64): string { return "kg"; }

function label<T extends int32 | float64>(n: T): string {
    return print(n);
}

export function count(): string { return label(7); }
export function weight(): string { return label(2.5); }
```

A choice without an overload is refused in the definition, even if no call uses it.

```ts {file="missing.ts" refused="CALL03"}
function print(n: int32): string { return "items"; }

function label<T extends int32 | float64>(n: T): string {
    return print(n);
}
```

```errors
return print(n);
       ^ CALL03 expected one compatible overload found T = float64 The argument does not match its parameter.
```

A helper with a bound that covers both types works too. An absence check still narrows `T | null` to `T`.

```ts {file="quantity.ts" call='status()' gives='"items"'}
function print<T extends int32 | float64>(n: T): string {
    return is<int32>(n) ? "items" : "kg";
}

function label<T extends int32 | float64>(n: T | null): string {
    if (n === null) { return "missing"; }
    return print<T>(n);
}

export function status(): string { return label<int32>(7); }
```

## Cover the bound in a switch

A type test distinguishes the chosen type without changing the declared type of `value`. A switch with a case for each permitted type needs no default.

```ts {file="which.ts" call='units()' gives='"kg"'}
function unit<T extends int32 | float64>(value: T): string {
    switch (value) {
        case is<int32>: return "pieces";
        case is<float64>: return "kg";
    }
}

export function units(): string { return unit(2.5); }
```

When a generic method implements a requirement, its numeric bound has to accept every type the interface permits.
