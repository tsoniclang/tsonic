---
title: "Functions and results"
description: "A function names a calculation or a sequence of steps. Its parameters say what the caller supplies, and its result type says what comes back."
spec: ["LANGUAGE.md", "lld/02-functions.md", "lld/20-records-and-patterns.md"]
---

## Define and call a function

Put a type after each parameter name. Write the result type after the closing parenthesis. The call supplies values in the same order as the parameters.

```ts {file="price.ts" call='price()' gives='375'}
function cost(units: int32, cents: int32): int32 {
    return units * cents;
}

export function price(): int32 {
    return cost(3, 125);
}
```

Use `export` to make a function available to other files. A declaration in the same file can call it by name, even before its definition. Supply each input once. For a variable number of inputs use [remaining arguments](rest.md).

## End a call without a value

A `void` function can reach the closing brace or use a bare `return` to stop early. Here `mut` lets the function change its caller's counter.

```ts {file="count.ts" call='count()' gives='2'}
function add(count: mut<int32>, items: int32): void {
    if (items < 0) { return; }
    count += items;
}

export function count(): int32 {
    let total = 0;
    add(total, 2);
    add(total, -1);
    return total;
}
```

## Return a value on each path

A function promising a value cannot reach the end without giving one. The closing brace marks the path for an empty basket here.

```ts {file="empty.ts" refused="BODY01"}
export function charge(items: int32): int32 {
    if (items > 0) { return 300; }
}
```

```errors
}
^ BODY01 expected int32 found Fallthrough A reachable path ends without returning a value.
```

Supply the missing result. A path that throws or runs forever never reaches the caller with a missing value.

```ts {file="delivery.ts" call='[charge(0),charge(2)]' gives='[0,300]'}
export function charge(items: int32): int32 {
    if (items > 0) { return 300; }
    return 0;
}
```

Use `never` for a function that cannot return normally. A function with only a `throw` and no written result otherwise gets `void`.

```ts {file="invalid.ts" call='charge(-1)' throws='Negative item count'}
function invalid(): never {
    throw new Error("Negative item count");
}

export function charge(items: int32): int32 {
    if (items < 0) { return invalid(); }
    return items * 100;
}
```

## Keep the value with `return`

A line break before the value, even inside a comment, is an error. This avoids the silent empty return that can occur in TypeScript.

```ts {file="newline.ts" refused="SYN12"}
export function total(): int32 {
    return
        300 + 75;
}
```

```errors
300 + 75;
^ SYN12 Start the return value on the same line as return, or write return; for a bare return.
```

Start the expression on the same line. Once it starts, the remaining lines follow ordinary expression rules.

```ts {file="multiline.ts" call='total()' gives='375'}
export function total(): int32 {
    return (
        300 + 75
    );
}
```

## Let the body give the result type

A local helper can omit the result type. The compiler combines the types of reachable return expressions. Here the result is `int32 | null`. Nothing at the call changes that result.

```ts {file="discount.ts" call='discount()' gives='0'}
function coupon(member: boolean) {
    if (member) { return 50; }
    return null;
}

export function discount(): int32 {
    return coupon(false) ?? 0;
}
```

Separate returns of `1` and `1.5` give two types. A single conditional expression has its own [joining rules](conditions.md). A return displaced by `finally` contributes nothing. Nested functions have their own results. An ordinary end mixed with a value gives an error even without a result annotation.

```ts {file="mixed.ts" refused="RESULT02"}
function coupon(member: boolean) {
    if (member) { return 50; }
}
```

```errors
}
^ RESULT02 Some ways through the function give a value and others end without one. Write the result, or give a value on every way.
```

Write the result for exports, `main`, public methods, functions without a body, overloads, operators, generators and results that are or contain [borrows](../ownership/returns.md). An inferred result that might contain a borrow needs a unique source. Use [origins](../ownership/origins.md) to name it when several inputs could supply it.

## Make change for a sale

The cashier needs the change in cents and the number of complete dollars in it. A helper checks the payment. A second helper formats the two parts. The public function makes the order of those steps explicit.

```ts {file="change.ts" call="receipt()" gives='"1 dollar, 25 cents"'}
function change(due: int32, paid: int32): int32 {
    if (paid < due) {
        throw new Error("Payment is short");
    }
    return paid - due;
}

function dollars(count: int32): string {
    if (count === 1) { return "1 dollar"; }
    return `${count} dollars`;
}

function describe(cents: int32): string {
    const whole = cents / 100;
    const rest = cents % 100;
    return `${dollars(whole)}, ${rest} cents`;
}

export function receipt(): string {
    const units = 3;
    const price = 125;
    const due = units * price;
    const paid = 500;
    const remaining = change(due, paid);
    return describe(remaining);
}
```
