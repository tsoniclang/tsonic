---
title: "Functions as arguments"
description: "Pass a function to let the caller decide one part of a calculation. Its type specifies the values that will be available each time it runs."
spec: ["lld/06-closures.md", "lld/05-generics.md", "OWNERSHIP.md"]
---

## Pass a named function

Write the name alone to pass the function. Add parentheses to call it. The `apply` function below calls its input on two separate amounts.

```ts {file="amount.ts" call='amount()' gives='60'}
type Rate = (price: int32) => int32;

function apply(rate: Rate): int32 {
    return rate(100) + rate(200);
}

function fifth(cents: int32): int32 {
    return cents / 5;
}

export function amount(): int32 {
    return apply(fifth);
}
```

## Specify the calculation at the call

An [arrow](arrows.md) can take its parameter type from the function being called. The loop invokes it once per item.

```ts {file="filter.ts" call='heavy()' gives='2'}
function count(items: Slice<int32>, keep: (kg: int32) => boolean): int32 {
    let matches = 0;
    for (const item of items) {
        if (keep(item)) { matches++; }
    }
    return matches;
}

export function heavy(): int32 {
    return count([3, 9, 12], kg => kg >= 8);
}
```

## Pass a writable place

The function type also specifies access. Each call of `update` here can change the original balance.

```ts {file="update.ts" call='balance()' gives='90'}
function twice(value: mut<int32>, update: (n: mut<int32>) => void): void {
    update(value);
    update(value);
}

export function balance(): int32 {
    let cents = 100;
    twice(cents, n => { n -= 5; });
    return cents;
}
```

## Call through a record

A function field needs the same arguments as a local function value. The expression before the argument list runs first, once.

```ts {file="record.ts" call='packed()' gives='425'}
type Service = { charge: (cents: int32) => int32 };

export function packed(): int32 {
    const packing: Service = { charge: cents => cents + 50 };
    return packing.charge(375);
}
```

A function value has one signature. Calling it with fewer inputs is an error even though an arrow can leave off unused parameters when it is defined.

```ts {file="arity.ts" refused="CALL02"}
export function packed(): int32 {
    const charge = (cents: int32) => cents + 50;
    return charge();
}
```

```errors
return charge();
       ^ CALL02 expected 1 found 0 No signature accepts this number of arguments, or an array has another number of elements.
```

Supply `charge(375)`.

## Pass a function on

An input can be passed to another function that calls it immediately. The lifetime of borrowed data matters when a function keeps a callback for later.

```ts {file="forward.ts" call='total()' gives='11'}
type Adjust = (amount: int32) => int32;

function pay(adjust: Adjust): int32 {
    return adjust(10);
}

function relay(change: Adjust): int32 {
    return pay(change);
}

export function total(): int32 {
    return relay(n => n + 1);
}
```

See [storing and returning functions](../ownership/retention.md) for the rules that apply when a callback outlives the call.

## Pass an overloaded function through an arrow

A function with several declarations needs a call to select one. Pass [an arrow that makes the call](overloads.md#pass-an-overloaded-function-through-an-arrow).

## Call a generic function inside an arrow

The callback here needs a fixed input type. The function `double` can accept several types, so passing its name alone gives `BODY05`.

```ts {file="generic.ts" refused="BODY05"}
function double<T extends int32 | float64>(value: T): T {
    return value + value;
}

function resize(change: (value: int32) => int32): int32 {
    return change(7);
}

export function stock(): int32 { return resize(double); }
```

```errors
export function stock(): int32 { return resize(double); }
                                               ^ BODY05 expected Callable This name cannot be a value here. Call the function, write new for a class, or name what the module contains.
```

Now `resize` receives one function of type `(value: int32) => int32`. Its body calls `double` with `int32`.

```ts {file="stock.ts" call="stock()" gives="14"}
function double<T extends int32 | float64>(value: T): T {
    return value + value;
}

function resize(change: (value: int32) => int32): int32 {
    return change(7);
}

export function stock(): int32 { return resize(n => double(n)); }
```

## Price a basket with two different rules

The basket supplies the quantities and prices. The caller chooses how to adjust each line. The same loop can give the regular total and the total during a promotion.

```ts {file="basket.ts" call="compare()" gives='"600 regular, 550 today"'}
type Line = { units: int32, cents: int32 };
type Rule = (line: Line) => int32;

function regular(line: Line): int32 {
    return line.units * line.cents;
}

function promotion(line: Line): int32 {
    const full = regular(line);
    if (line.units >= 3) { return full - 50; }
    return full;
}

function total(lines: Line[], price: Rule): int32 {
    let cents = 0;
    for (const line of lines) {
        cents += price(line);
    }
    return cents;
}

export function compare(): string {
    const basket: Line[] = [
        { units: 3, cents: 100 },
        { units: 2, cents: 150 }
    ];
    const usual = total(basket, regular);
    const today = total(basket, promotion);
    return `${usual} regular, ${today} today`;
}
```
