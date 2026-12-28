---
title: "Comments, semicolons and names"
description: "A comment explains a choice in the source. A semicolon ends a statement, and a name identifies a declaration by its spelling and scope."
spec: ["LANGUAGE.md", "lld/01-source-to-signatures.md"]
---

## Explain a decision

A comment starting with `//` runs to the end of its line. A comment starting with `/*` runs to the next `*/`. Block comments can take several lines. A comment ends at the first closing mark, so avoid nesting them.

```ts {file="change.ts" call="change(450)" gives="50"}
export function change(price: int32): int32 {
    // The machine accepts only five-dollar notes.
    const paid = 500;
    /* All amounts in this machine are in cents.
       Return the change in the same unit. */
    return paid - price;
}
```

Inside quotes the same marks are part of the text.

```ts {file="path.ts" call="path()" gives='"//files/invoices"'}
export function path(): string {
    return "//files/invoices";
}
```

## End a statement

A statement is a step such as declaring a variable or returning a value. Use a semicolon between statements on one line. A line break can end a statement if the next token cannot continue it. A closing brace can also end the preceding statement.

```ts {file="stock.ts" call="stock()" gives="12"}
export function stock(): int32 {
    const shelf = 10
    const window = 2
    return shelf + window
}
```

An operator at the start of the next line can continue the current expression. Both additions here belong to the same calculation.

```ts {file="stock.ts" call="total()" gives="17"}
export function total(): int32 {
    const shelf = 10; const window = 2;
    const items = shelf
        + window
        + 5;
    return items;
}
```

A line starting with `(` or `[` can continue the previous expression. Here the compiler treats the second line as a call on the number 1. The message means that a number cannot be called.

```ts {file="lines.ts" refused="CALL01"}
export function count(): int32 {
    const a = 1
    (2);
    return a;
}
```

```errors
const a = 1
          ^ CALL01 expected Callable found int32 This expression cannot be called.
```

Write a semicolon after each statement to make the boundary clear. If the second number belongs in the total, write the operation explicitly.

```ts {file="lines.ts" call="count()" gives="3"}
export function count(): int32 {
    const a = 1;
    const b = 2;
    return a + b;
}
```

## Start a return value on the same line

An expression after `return` starts on that line. A line break inside a comment counts too. TypeScript can interpret the first line as returning no value. Tsonic reports a mistake when the next line starts an expression, even in a function that returns no value.

```ts {file="charge.ts" refused="SYN12"}
export function charge(units: int32): int32 {
    return
        units * 25;
}
```

```errors
units * 25;
^ SYN12 Start the return value on the same line as return, or write return; for a bare return.
```

Put the opening parenthesis next to `return`. The rest of the expression can continue on later lines. For a return with no value, write `return;` to end it explicitly.

```ts {file="charge.ts" call="charge(3)" gives="85"}
export function charge(units: int32): int32 {
    return (
        units * 25
        + 10
    );
}
```

## Give a value a name

A name can start with a letter, an underscore or a dollar sign. Digits may follow. The letter rules use Unicode 15.1. The compiler compares the decoded spelling exactly. Case matters, and a combined letter and accent can differ from a letter followed by an accent.

```ts {file="names.ts" call="cost()" gives="220"}
export function cost(): int32 {
    const café = 200;
    const tax2 = 15;
    const $extra = 5;
    return café + tax2 + $extra;
}
```

A single underscore is an ordinary local name. Its special role as a wildcard belongs to [type patterns](../types/patterns.md). Declaring the same local twice in the same block is an error.

```ts {file="ticket.ts" refused="BIND01"}
export function cost(): int32 {
    const price = 200;
    const price = 250;
    return price;
}
```

```errors
const price = 250;
      ^ BIND01 This name is already declared in the same scope, or one assignment writes this place twice.
```

Use a new name for a different value, or [let](variables.md) to change the first value. A declaration in an inner [scope](scope.md) can temporarily hide an outer declaration.

```ts {file="ticket.ts" call="cost()" gives="250"}
export function cost(): int32 {
    const price = 200;
    const fee = 50;
    return price + fee;
}
```

## Distinguish a type from a value

The compiler looks for a type in a type position and a value in an expression. The two can have the same name. A class provides both a type and a way to construct its values.

```ts {file="distance.ts" call="distance()" gives="300"}
type Metres = int32;

export function distance(): Metres {
    const Metres = 300;
    return Metres;
}
```

The [automatic imports](../modules/package-settings.md) of this package make names such as `int32` available throughout its files. A closer declaration with the same spelling can hide one. For example, a function called `checked` behaves like the function you wrote. It gives no special overflow check.

```ts {file="fees.ts" call="fee(25)" gives="30"}
function move(amount: int32): int32 {
    return amount + 5;
}

export function fee(amount: int32): int32 {
    return move(amount);
}
```
