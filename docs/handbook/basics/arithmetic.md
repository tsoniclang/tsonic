---
title: "Arithmetic, overflow and division"
description: "Use whole numbers to count complete groups and floating-point numbers to keep a fraction. Decide where a result outside the range of its type should stop a calculation."
spec: ["VALUES.md", "lld/08-failure.md"]
---

## Calculate a price

Multiplication runs before addition. Parentheses change that order. Both operands of each operation have the same [number type](numbers.md).

```ts {file="snacks.ts" call="price(3)" gives="825"}
export function price(people: int32): int32 {
    const sandwich = 225;
    const drink = 75;
    const discount = 25;
    return people * (sandwich + drink - discount);
}
```

## Divide into complete groups

For integers, `/` gives the whole part of a quotient, rounding towards zero. The remainder operator `%` gives what is left. A negative dividend gives a negative remainder unless the division is exact.

```ts {file="boxes.ts" call="[packing(17), packing(-17)]" gives='["2 boxes, 5 loose", "-2 boxes, -5 loose"]'}
export function packing(items: int32): string {
    const boxes = items / 6;
    const loose = items % 6;
    return `${boxes} boxes, ${loose} loose`;
}
```

Unlike JavaScript division, integer division by zero [throws an error](../errors/throwing.md). The same applies to an integer remainder with zero as the second number.

```ts {file="shares.ts" call="share(0)" throws="Division by zero"}
export function share(people: int32): int32 {
    return 1200 / people;
}
```

To keep a fractional part, choose floating-point numbers. For a floating-point division by zero, a positive amount gives infinity and zero divided by zero gives NaN, a value meaning “not a number”. Floating-point remainder by zero gives NaN too.

```ts {file="distance.ts" call="[average(2), average(0)]" gives="[2.5, Infinity]"}
export function average(hours: float64): float64 {
    return 5.0 / hours;
}
```

## Raise a number to a power

`**` raises the left number to the power on the right. For an integer base the exponent is a `uint32`, a nonnegative whole number. Exponent zero gives one. In a chain the rightmost power runs first.

```ts {file="storage.ts" call="[capacity(0), capacity(10)]" gives="[1, 1024]"}
export function capacity(bits: uint32): int32 {
    return 2 ** bits;
}
```

For a floating-point power both numbers must have the same floating type. The platform calculates it at run time. The last digits can vary, so a [compile-time calculation](../compile-time/comptime.md) cannot depend on it.

```ts {file="square.ts" call="side(81)" gives="9"}
export function side(area: float64): float64 {
    return area ** 0.5;
}
```

## Recognise overflow

Overflow means that the mathematical result falls outside the range of its type. Integer addition, subtraction, multiplication, negation and powers wrap around at the width of that type. A `uint8` counter has 256 possible states.

```ts {file="dial.ts" call="tick(255)" gives="0"}
export function tick(counter: uint8): uint8 {
    return counter + 1;
}
```

A signed number wraps from its largest to its smallest value. The smallest signed number also wraps when you negate it or divide it by −1. The remainder of that division is zero.

```ts {file="meter.ts" call="[next(127), opposite(-128)]" gives="[-128, -128]"}
export function next(n: int8): int8 { return n + 1; }
export function opposite(n: int8): int8 { return n / -1; }
```

## Stop on overflow

Put `checked` around the integer calculation that must fit. The check applies to the operations written inside its parentheses. If you call a function there, calculations inside the function still follow its own rules.

```ts {file="limit.ts" call="tick(255)" throws="The result does not fit the type"}
export function tick(counter: uint8): uint8 {
    return checked(counter + 1);
}
```

## Fill a delivery van

A crate holds six bottles. Charge for each full or partial crate. Count a partial crate by testing the remainder, then check that the charge fits. The caller gets the crate count and the total in cents on one line.

```ts {file="van.ts" call="shipping(17, 75)" gives='"3 crates, 225 cents"'}
function cratesFor(bottles: uint32): uint32 {
    const size: uint32 = 6;
    const full = bottles / size;
    const spare = bottles % size;

    if (spare === 0) {
        return full;
    }
    return full + 1;
}

function deliveryCost(crates: uint32, rate: uint32): uint32 {
    return checked(crates * rate);
}

export function shipping(bottles: uint32, rate: uint32): string {
    const crates = cratesFor(bottles);

    if (crates === 0) {
        return "No delivery";
    }

    const cost = deliveryCost(crates, rate);
    const unit = crates === 1 ? "crate" : "crates";
    return `${crates} ${unit}, ${cost} cents`;
}
```
