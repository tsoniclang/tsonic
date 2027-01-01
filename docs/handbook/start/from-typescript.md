---
title: "Tsonic for TypeScript programmers"
description: "Tsonic uses TypeScript syntax. When moving code, start with the types of the values, who owns them and which results may be missing."
spec: ["LANGUAGE.md", "VALUES.md", "OWNERSHIP.md"]
---

## Add up two orders

The first file is a TypeScript program. Its `number` type and optional field belong to TypeScript, so the Tsonic checker skips this version. An absent discount counts as zero.

```ts sketch
type Order = { price: number, discount?: number };

export function total(): number {
    const orders: Order[] = [
        { price: 500, discount: 50 },
        { price: 200 }
    ];
    let amount = 0;
    for (const order of orders) {
        amount += order.price - (order.discount ?? 0);
    }
    return amount;
}
```

In Tsonic choose integer cents and store `null` explicitly for the missing discount. The loop and the calculation stay the same.

```ts {file="orders.ts" call="total()" gives="650"}
type Order = { price: int32, discount: int32 | null };

export function total(): int32 {
    const orders: Order[] = [
        { price: 500, discount: 50 },
        { price: 200, discount: null }
    ];
    let amount = 0;
    for (const order of orders) {
        amount += order.price - (order.discount ?? 0);
    }
    return amount;
}
```

## Choose what a number means

A TypeScript price and count may both use `number`. In Tsonic, choose the size of each whole number and decide which quantities need fractions. A count and a price in cents can use `uint32` when both are nonnegative and fit in 32 bits.

```ts {file="ticket.ts" call="total(3, 125)" gives="375"}
import { multiply } from "common:checked";

export function total(count: uint32, price: uint32): uint32 {
    return multiply(count, price);
}
```

The `multiply` function reports overflow. Overflow in ordinary integer multiplication depends on the target and build. Integer division drops the fractional part. To keep a fraction, [convert](../basics/conversions.md) the numbers before dividing.

```ts {file="ticket.ts" call="mean(375, 2)" gives="187.5"}
export function mean(total: uint32, count: uint32): float64 {
    return float64(total) / float64(count);
}
```

## Translate expressions and tests

These ten common forms show where Tsonic expects a different choice. The [complete table of refused forms](restrictions.md#look-up-a-refused-form) includes the compiler codes and a replacement for each expression or declaration.

| TypeScript | Tsonic | Where to read more |
| --- | --- | --- |
| `a == b` | `a === b` | [Booleans and comparisons](../basics/comparisons.md) |
| `a!` | `a ?? 0` supplies a number | [Missing values](../basics/absence.md) |
| `a?.b` | `a === null ? null : a.b` | [Missing values](../basics/absence.md) |
| `text[0]` | Read `text.code(text.start())`. If the result is non-null, use `fromCode` for the first character as text. | [Characters and positions](../basics/characters.md#step-through-the-text) |
| `if (count)` | `if (count > 0)` for a positive count | [Booleans and comparisons](../basics/comparisons.md) |
| `any` | Use a union of the permitted types. | [Unions and narrowing](../types/unions.md) |
| `fee(price?: number)` | Accept `int32` or `null` and pass `null` explicitly. | [Missing values](../basics/absence.md) |
| `Promise<number>` | `Task<int32>`. Use `Task` for asynchronous results. | [Async functions and tasks](../concurrency/async.md) |
| `a.push(5)` | `a.push(5)` | [Lists](../collections/lists.md) |
| `a.map(convert)` | Build a new list in a loop. | [Map, filter, reduce and sort](../collections/algorithms.md) |

To count characters use [characterCount](../basics/characters.md). In an expression such as `-(x ** 2)`, the parentheses make it clear that the sign applies to the whole power.

Write `null` for a missing value. The JavaScript declaration reader translates foreign `undefined` to `null`. A test for absence leaves zero, false and the empty string alone. Decide explicitly what the program should do if there is no value.

```ts {file="delivery.ts" refused="SYN03"}
type Address = { street: string };

export function street(home: Address | null): string | null {
    return home?.street;
}
```

```errors
return home?.street;
            ^ SYN03 expected Expression found . The next token does not match the required syntax. There is no ?. here. Compare the value with null first.
```

The caller gets the same choice of a street or a missing value with this explicit test.

```ts {file="delivery.ts" call="street(null)" gives="null"}
type Address = { street: string };

export function street(home: Address | null): string | null {
    return home === null ? null : home.street;
}
```

## Translate declarations and types

Use exact types for the values a function accepts. A [union](../types/unions.md) lists the alternatives. A class participates in an interface through its declaration. Two classes with the same fields still have separate types.

For `keyof`, conditional types, mapped types and generic arrows, see [translating a type expression](../generics/functions.md#translate-a-typescript-type-expression). For inheritance, declarations and modules see [forms left out](restrictions.md).

## Choose a collection

A literal with three items normally gives a fixed array of size three. Add an explicit list type when the length can change. A slice borrows a range without copying it.

A `const` protects the elements too. Use `let` if the program will add to a list. To get a second list of the same numbers, copy the elements explicitly with a spread.

```ts {file="orders.ts" call="orders()" gives='"2 original, 3 now"'}
export function orders(): string {
    const first: int32[] = [5, 7];
    let current = [...first];
    current.push(9);
    return `${first.len()} original, ${current.len()} now`;
}
```

## Decide who can change a value

Passing a record to a function lets that function read it. Use `mut` to allow a change for the duration of a call. Use `owned` for an input the function keeps and `move` to give it up. For shared objects, closures and graph structures, see [TypeScript ownership patterns](../ownership/typescript.md).

This queue receives a list from its caller. Each use of `serve` borrows the queue for a change. At the end `collect` takes ownership of the remaining names and gives the caller a single string.

```ts {file="waiting.ts" call="queue()" gives='"Served Ana, waiting Lee and Kim"'}
function serve(names: mut<string[]>): string | null {
    if (names.len() === 0) {
        return null;
    }
    return names.remove(0);
}

function collect(names: owned<string[]>): string {
    if (names.len() === 0) {
        return "nobody";
    }
    return names.join(" and ");
}

function next(names: owned<string[]>): string {
    let waiting = move(names);
    const first = serve(waiting) ?? "nobody";
    const rest = collect(move(waiting));
    return `Served ${first}, waiting ${rest}`;
}

export function queue(): string {
    const names: string[] = ["Ana", "Lee", "Kim"];
    return next(move(names));
}
```
