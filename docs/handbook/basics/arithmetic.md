---
title: "Arithmetic, overflow and division"
description: "Use whole numbers to count complete groups and floating-point numbers to keep a fraction. Decide where a result outside the range of its type should stop a calculation."
spec: ["VALUES.md", "RESOURCES.md"]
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

Integer division by zero [throws an error](../errors/throwing.md). The same applies to an integer remainder with zero as the second number.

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

For a floating-point remainder, discard the fractional part of the quotient. A finite amount divided into infinitely large groups leaves the original amount. An infinite amount has no defined remainder.

```ts {file="offcuts.ts" call="[offcut(-7.5, 2), offcut(3, Infinity), offcut(Infinity, 4), offcut(1, 0)]" gives="[-1.5, 3, NaN, NaN]"}
export function offcut(length: float64, width: float64): float64 {
    return length % width;
}
```

## Raise a number to a power

`**` raises the left number to the power on the right. For an integer base the exponent is a `uint32`, a nonnegative whole number. Exponent zero gives one. In a chain the rightmost power runs first.

```ts {file="storage.ts" call="[capacity(0), capacity(10)]" gives="[1, 1024]"}
export function capacity(bits: uint32): int32 {
    return 2 ** bits;
}
```

A minus sign directly in front of the base would leave the order unclear.

```ts {file="change.ts" refused="SYN06"}
export function change(amount: int32): int32 {
    return -amount ** 2;
}
```

```errors
return -amount ** 2;
               ^ SYN06 in Expression found ** This is not part of the language here. Say what the sign belongs to: (-a) ** b, or -(a ** b).
```

Put parentheses around the signed base to square it. Put them around the power to negate its result.

```ts {file="change.ts" call="[square(3), loss(3)]" gives="[9, -9]"}
export function square(amount: int32): int32 { return (-amount) ** 2; }
export function loss(amount: int32): int32 { return -(amount ** 2); }
```

For a floating-point power both numbers must have the same floating type. The platform calculates it at run time. The last digits can vary, so a [compile-time calculation](../compile-time/comptime.md) cannot depend on it. Even the result for one raised to NaN or for either sign of one raised to infinity can depend on the platform.

```ts {file="square.ts" call="side(9)" gives="3"}
export function side(area: float64): float64 {
    return area ** 0.5;
}
```

The last digits of `81.0 ** 0.5` can vary by target. For a square root use [`Math.sqrt`](../libraries/globals.md#import-a-global-name).

## Recognise overflow

Overflow means that the mathematical result falls outside the range of its type. For integer addition, subtraction, multiplication, negation and powers, what happens then depends on the target and build. The compiler rejects an overflowing operation on constant operands, even inside a branch that never runs.

Use `common:wrapping` for a counter that starts again at zero after 255.

```ts {file="dial.ts" call="tick(255)" gives="0"}
import { add } from "common:wrapping";

export function tick(counter: uint8): uint8 {
    return add(counter, 1);
}
```

Wrapping addition also takes a signed number from its largest value to its smallest. Division has its own rule. The smallest signed number divided by −1 gives that same number, with remainder zero.

```ts {file="meter.ts" call="[next(127), opposite(-128)]" gives="[-128, -128]"}
import { add } from "common:wrapping";

export function next(n: int8): int8 { return add(n, 1); }
export function opposite(n: int8): int8 { return n / -1; }
```

| Function in `common:wrapping` | Mathematical operation |
| --- | --- |
| `add(a, b)` | `a + b` |
| `subtract(a, b)` | `a - b` |
| `multiply(a, b)` | `a * b` |
| `negate(a)` | `-a` |
| `power(a, n)` | `a ** n` with an exponent of type `uint32` |

Each function keeps the low bits that fit the integer type of its arguments. An argument that is itself a calculation follows the ordinary rule. In `add(a, b * c)` only the addition wraps. For a wrapping product use `add(a, multiply(b, c))`.

```ts {file="mix.ts" call="mix(200, 3, 100)" gives="244"}
import { add, multiply } from "common:wrapping";

export function mix(a: uint8, b: uint8, c: uint8): uint8 {
    return add(a, multiply(b, c));
}
```

The product 300 keeps 44 in eight bits. The sum is 244.

### Import the operations from the language

`common:wrapping` passes on five operations of the language. The module `lang:arithmetic` has them under longer names. Use those in a project without the common library, or in a file that has its own `add`.

```ts {file="edges.ts" call="edges(250, 10)" gives="[4, 240, 196, 6, 36]"}
import {
    wrappingAdd, wrappingMultiply, wrappingNegate,
    wrappingPower, wrappingSubtract
} from "lang:arithmetic";

export function edges(a: uint8, b: uint8): uint8[] {
    return [
        wrappingAdd(a, b),
        wrappingSubtract(a, b),
        wrappingMultiply(a, b),
        wrappingNegate(a),
        wrappingPower(a, 2),
    ];
}
```

The sum 260 keeps 4 in eight bits.

### Use wrapping values with operators

`Wrapping<T>` holds one integer in the read-only field `value`. Its `+`, `-` and `*` always wrap. Use it when many operations in a row must wrap, or to choose wrapping for a [generic function](../generics/capabilities.md#require-an-arithmetic-operation) that needs `Add`, `Subtract` or `Multiply`.

```ts {file="checksum.ts" call='checksum("Tea")' gives="83952"}
import { Wrapping } from "common:wrapping";

export function checksum(text: string): uint32 {
    let sum = new Wrapping<uint32>(0);
    const factor = new Wrapping<uint32>(31);
    for (const c of text) {
        sum = sum * factor + new Wrapping<uint32>(c.code);
    }
    return sum.value;
}
```

### Overflow in constants

The compiler knows the result when all operands are constants. It refuses a result outside the type.

```ts {file="limit.ts" refused="CONST03"}
export function limit(full: boolean): int8 {
    const top: int8 = 127;
    return full ? top + 1 : 0;
}
```

The refusal does not depend on `full`. Use `add` from `common:wrapping` to get −128 here.

## Stop on overflow

Import `add` from `common:checked` to report overflow. Use the function at each operation whose result must fit.

```ts {file="limit.ts" call="tick(255)" throws="The result does not fit the type"}
import { add } from "common:checked";

export function tick(counter: uint8): uint8 {
    return add(counter, 1);
}
```

Use `add` inside the function that performs the addition to report overflow to its caller.

```ts {file="counter.ts" call="next(255)" throws="The result does not fit the type"}
import { add } from "common:checked";

function advance(count: uint8): uint8 { return add(count, 1); }
export function next(count: uint8): uint8 { return advance(count); }
```

For the smallest signed value and a divisor of −1, the remainder still fits even though the quotient would overflow.

```ts {file="balance.ts" call="remaining(-128)" gives="0"}
import { remainder } from "common:checked";

export function remaining(balance: int8): int8 {
    return remainder(balance, -1);
}
```

## Fill a delivery van

A crate holds six bottles. Charge for each full or partial crate. Count a partial crate by testing the remainder, then check that the charge fits. The caller gets the crate count and the total in cents on one line.

```ts {file="van.ts" call="shipping(17, 75)" gives='"3 crates, 225 cents"'}
import { multiply } from "common:checked";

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
    return multiply(crates, rate);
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
