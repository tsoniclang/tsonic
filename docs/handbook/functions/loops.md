---
title: "While, do and for loops"
description: "Use a loop to repeat work while a boolean condition holds. Choose the loop by when the condition must run and what changes between rounds."
spec: ["LANGUAGE.md", "lld/02-functions.md", "lld/03-ownership.md", "lld/04-unions.md"]
---

## Check before entering

A `while` loop checks the condition before every round. When no packages are waiting the body never runs.

```ts {file="crates.ts" call='[crates(0),crates(13)]' gives='[0,3]'}
export function crates(items: int32): int32 {
    let left = items;
    let boxes = 0;
    while (left > 0) {
        left -= 6;
        boxes++;
    }
    return boxes;
}
```

The braces give each round a fresh scope. A name declared there is unavailable in the next test.

## Run the body at least once

With `do`, the test follows the body. Even zero has one decimal digit, so a count that starts at zero must increase once.

```ts {file="digits.ts" call='[digits(0),digits(245)]' gives='[1,3]'}
export function digits(value: int32): int32 {
    let n = value;
    let count = 0;
    do {
        count++;
        n /= 10;
    } while (n > 0);
    return count;
}
```

A `continue` goes to that final test. The semicolon after the test can be left out.

## Put the steps together

A classic `for` gives the starting value, the test and the step in one place. Initialization runs once. The test runs before the body, and the step runs after each completed round.

```ts {file="week.ts" call='days()' gives='15'}
export function days(): int32 {
    let total = 0;
    for (let day = 1; day <= 5; day++) {
        total += day;
    }
    return total;
}
```

Use `continue` to go to the step. Use `break` to leave without taking the step. For just the elements of a collection see [for of](for-of.md).

## Update an element by index

When changing a list, use an index so that the loop need not borrow the whole list. List positions and the result of `len()` are `uint32`.

```ts {file="raise.ts" call='second()' gives='140'}
export function second(): int32 {
    let prices: int32[] = [100, 120];
    for (let i: uint32 = 0; i < prices.len(); ++i) {
        prices[i] += 20;
    }
    return prices[1];
}
```

## Give a variable a value on every path

A loop with a test at the top can run zero times. Initializing a variable only inside that loop can leave it unreadable afterwards.

```ts {file="missing.ts" refused="LOCAL01"}
export function last(limit: int32): int32 {
    let result: int32;
    let i = 0;
    while (i < limit) {
        result = i;
        i++;
    }
    return result;
}
```

```errors
return result;
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

Choose a starting value for the empty case, or return `null` there. When every path through a `do` body assigns a value before leaving, the compiler knows the assignment has happened.

```ts {file="once.ts" call='last(4)' gives='3'}
export function last(limit: int32): int32 {
    let result: int32;
    let i = 0;
    do {
        result = i;
        i++;
    } while (i < limit);
    return result;
}
```

Here `last(0)` would also run once and return zero. Pick this form only when the first round always makes sense. Each later round must still have all the values it needs, including owners [moved](../ownership/ownership.md) in earlier rounds.
