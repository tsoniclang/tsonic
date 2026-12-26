---
title: "Tsonic"
description: "Tsonic is a programming language with TypeScript syntax and an ownership system. Install the command and choose a compiler for each target."
spec: ["lld/21-command.md", "HLD.md", "LANGUAGE.md", "VALUES.md", "OWNERSHIP.md"]
---

## Install Tsonic

**1. Platform**

Create the platform project. Use `npm init -y` for JavaScript, [Pixi for Mojo](../mojo/build.md), [the .NET SDK for C#](../csharp/build.md) or [Cargo for Rust](../rust/build.md). Keep the platform manifest when adding Tsonic to an existing project.

**2. Tsonic**

Install Tsonic in that folder. Run `npm init -y` if it has no `package.json`.

```sh
npm install --save-dev tsonic
```

Install one or more backends. The middle column gives the name to use in `tsonic.json`.

| Target | Key | Command |
| --- | --- | --- |
| [JavaScript](../javascript/build.md) | `js` | `npm install --save-dev @tsonic/javascript` |
| [Mojo](../mojo/build.md) | `mojo` | `npm install --save-dev @tsonic/mojo` |
| [C#](../csharp/build.md) | `csharp` | `npm install --save-dev @tsonic/csharp` |
| [Rust](../rust/build.md) | `rust` | `npm install --save-dev @tsonic/rust` |

npm selects the compiler binary for Linux x64 with glibc or macOS on Apple silicon. Install Tsonic libraries through npm for every target. For example, use `npm install @tsonic/globals-js` for a JavaScript console. Run `npx tsonic new js` for JavaScript or substitute another key from the table. This writes only `tsonic.json`, `src/main.ts` and `tsconfig.json`.

**1. Tsonic writes the files**

Run `npx tsonic build`. The command prints the next step and stops.

**2. The platform builds them**

Run Node directly for JavaScript or use Mojo, the .NET SDK or Cargo to compile the generated source. See `npx tsonic help js` or substitute your target key.

[Run your first program](install.md) or [choose a target](../reference/targets.md) in `tsonic.json`. The `targets` field tells `npx tsonic build` which installed backends to call. A missing backend gives a message naming the package to install.

## Write a function

Tsonic checks number types, missing values and [ownership](../ownership/values.md) before it generates code. The [guide for TypeScript programmers](from-typescript.md) explains which parts of an existing program need changes.

A shop sells notebooks for 250 cents each. The function takes a whole number of notebooks and returns the amount in cents.

```ts {file="notebooks.ts" call="total(3)" gives="750"}
export function total(count: int32): int32 {
    const price = 250;
    return count * price;
}
```

A colon gives the type of the input and another gives the type of the result. Here both are `int32`, a signed integer with 32 bits. The compiler gives `price` the same type from its first value. The word `export` makes the function available outside the file.

Each example here shows a complete file. The line below it gives the call and its result.

## Choose a number type

Tsonic checks the types on both sides of an operation. To sell a length of fabric by the metre, convert the number of rolls to a floating-point number before multiplying by the length of a roll.

```ts {file="fabric.ts" call="metres(3)" gives="4.5"}
export function metres(rolls: int32): float64 {
    return float64(rolls) * 1.5;
}
```

[Integer arithmetic](../basics/arithmetic.md) wraps when a result passes the end of its range. Wrap a calculation in `checked` to report an error instead. An eight-bit unsigned number holds values from 0 through 255.

```ts {file="stock.ts" call="restock(250, 10)" throws="The result does not fit the type"}
export function restock(left: uint8, delivery: uint8): uint8 {
    return checked(left + delivery);
}
```

## Represent a missing value

A price of zero and an unknown price are different. The type `int32 | null` admits a whole number or a missing value. After the test for `null` the compiler knows the price is a number.

```ts {file="label.ts" call="[label(0), label(null)]" gives='["0 cents", "Ask at the counter"]'}
export function label(price: int32 | null): string {
    if (price === null) {
        return "Ask at the counter";
    }
    return `${price} cents`;
}
```

The backticks make a [template](../basics/strings.md). The expression between the braces supplies part of its text.

## Read or change a value

A record puts related fields together. Here the caller owns the record. Another function can read it for the duration of a call. This is a borrow. The compiler catches an attempt to change a value through a read-only input.

```ts {file="stock.ts" refused="FIELD06"}
type Stock = { left: int32 };

function sell(stock: Stock): void {
    stock.left -= 1;
}
```

```errors
stock.left -= 1;
^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

Write `mut<Stock>` to borrow the record for a change. At the call, the compiler checks that nobody else is using the same storage in a conflicting way. The caller can read the new value after the call returns.

```ts {file="stock.ts" call="afterSale()" gives="3"}
type Stock = { left: int32 };

function sell(stock: mut<Stock>): void {
    if (stock.left > 0) { stock.left -= 1; }
}

export function afterSale(): int32 {
    let pens = { left: 4 };
    sell(pens);
    return pens.left;
}
```

[Ownership](../ownership/values.md) also decides who can keep a value and when to release it. Files, locks and other resources can require [cleanup](../errors/cleanup.md) even when a function ends in an error.

## Put a size in a type

In a fixed array the size is part of the type. A function can use that size as an input known at compile time. The compiler finds the size from the argument at each call.

```ts {file="sales.ts" call="sales()" gives="12"}
function sum<N extends comptime<uint32>>(days: int32[N]): int32 {
    let result = 0;
    for (const count of days) {
        result = checked(result + count);
    }
    return result;
}

export function sales(): int32 {
    return sum([3, 4, 5]);
}
```

A [generic function](../generics/functions.md) can also work with several types of value. [Compile-time code](../compile-time/comptime.md) can calculate constants and inspect types during a build.

## Read and total an order

This program receives one count per line. A blank line adds nothing. A bad number gives a message with its line number. The constant price is in cents, so the total stays an integer.

```ts {file="order.ts" call='[order("4\n\n2"), order("4\nmissing")]' gives='["6 books, 1500 cents", "Check line 2"]'}
type Order = { count: uint32, cents: uint32 };

function add(order: mut<Order>, count: uint32): void {
    const price: uint32 = 250;
    order.count = checked(order.count + count);
    order.cents = checked(order.cents + count * price);
}

export function order(text: string): string {
    let current: Order = { count: 0, cents: 0 };
    let number: uint32 = 0;
    const lines = text.split("\n");

    for (const line of lines) {
        number += 1;
        const entry = line.trim();
        if (entry.isEmpty) { continue; }

        const count = uint32.parse(entry);
        if (count === null) {
            return `Check line ${number}`;
        }
        add(current, count);
    }

    return `${current.count} books, ${current.cents} cents`;
}
```

## Find a chapter

- Start with [installation](install.md), [compiler errors](diagnostics.md) or the [guide for TypeScript programmers](from-typescript.md).
- Learn the [basics](../basics/variables.md), [functions and control flow](../functions/functions.md), [data types](../types/aliases.md) and [collections](../collections/arrays.md).
- Follow [generics](../generics/functions.md), [ownership](../ownership/values.md), [errors and cleanup](../errors/throwing.md), [async and threads](../concurrency/async.md) or [compile time](../compile-time/constants.md).
- Build a package with [modules](../modules/imports.md), [libraries](../libraries/files.md) and the [command line](../command-line/new.md).
- [Run calculations on a GPU](../gpu/first.md) from a Tsonic program.
- Run a [worked project](../projects/word-count.md) or look up a rule in the [reference](../reference/types.md).
