---
title: "Scope and later assignment"
description: "A name is visible only in the part of a program that declares it. Every path to a read must have given the variable a value."
spec: ["LANGUAGE.md", "lld/03-ownership.md"]
---

## Keep a name inside a block

A pair of braces encloses a block. Code inside the block can see variables declared in the surrounding function. A declaration inside the block ends at its closing brace.

```ts {file="discount.ts" call="price(true)" gives="900"}
export function price(member: boolean): int32 {
    let cents = 1000;
    if (member) {
        const discount = 100;
        cents -= discount;
    }
    return cents;
}
```

The function can read `cents` after the block. Moving the subtraction outside the block loses the name `discount`.

```ts {file="discount.ts" refused="BIND04"}
export function price(member: boolean): int32 {
    const cents = 1000;
    if (member) {
        const discount = 100;
    }
    return cents - discount;
}
```

```errors
return cents - discount;
               ^ BIND04 "discount" No value with this name is visible here.
```

## Distinguish two names with the same spelling

An inner declaration can hide a name outside its block. This is called shadowing. The fee inside the block is 50 cents. Once the block ends the name means the original 200 cents again.

```ts {file="fees.ts" call="fees()" gives="250"}
export function fees(): int32 {
    const fee = 200;
    let total = 0;
    {
        const fee = 50;
        total += fee;
    }
    return total + fee;
}
```

A local declared directly in a function body cannot reuse the name of a parameter (BIND01), but a nested block can hide that name.

## Give a variable its first value later

Write a type if there is no initial value from which to infer it. A `let` without an initial value has no default. Assign it a value before reading it.

```ts {file="delivery.ts" refused="LOCAL01"}
export function delivery(express: boolean): int32 {
    let days: int32;
    if (express) { days = 1; }
    return days;
}
```

```errors
return days;
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

When `express` is false, the function arrives at `return` without assigning `days`. Give that path its own value.

```ts {file="delivery.ts" call="[delivery(true), delivery(false)]" gives="[1, 4]"}
export function delivery(express: boolean): int32 {
    let days: int32;
    if (express) {
        days = 1;
    }
    else {
        days = 4;
    }
    return days;
}
```

An early return also works. No call reaches the last line without first setting `days`.

```ts {file="delivery.ts" call="[delivery(true), delivery(false)]" gives="[1, 4]"}
export function delivery(express: boolean): int32 {
    let days: int32;
    if (express) { return 1; }
    days = 4;
    return days;
}
```

## Account for an empty loop

A `while` loop may run zero times. If there were no deliveries, the dispatch desk still needs a value to display. Here a [missing value](absence.md) tells the caller that no box received a number.

```ts {file="dispatch.ts" call="[lastBox(0), lastBox(3)]" gives="[null, 3]"}
export function lastBox(count: int32): int32 | null {
    let last: int32 | null = null;
    let next = 1;
    while (next <= count) {
        last = next;
        next += 1;
    }
    return last;
}
```
