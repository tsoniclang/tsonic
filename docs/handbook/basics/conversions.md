---
title: "Convert between number types"
description: "Write the destination type like a function to convert a number. The source and destination determine whether the result is exact, rounded or outside the allowed range."
spec: ["VALUES.md"]
---

## Multiply a count by a fraction

A roll holds one and a half metres of fabric. A count of rolls has type `int32`. Multiplication tries to use that type for the other number, but `1.5` has a fractional part.

```ts {file="rolls.ts" refused="NUM01"}
export function metres(count: int32): float64 {
    return count * 1.5;
}
```

```errors
return count * 1.5;
               ^ NUM01 expected int32 found Float The numeric literal does not fit the required type.
```

The message points to the literal. Convert the count before multiplying, so both numbers can have the type `float64`.

```ts {file="rolls.ts" call="metres(3)" gives="4.5"}
export function metres(count: int32): float64 {
    return float64(count) * 1.5;
}
```

## Add numbers of different sizes

A register may hold an 8-bit reading while your running total is a 32-bit number. The compiler needs one type for both sides of the addition.

```ts {file="readings.ts" refused="BODY03"}
export function add(total: uint32, reading: uint8): uint32 {
    return total + reading;
}
```

```errors
return total + reading;
               ^ BODY03 expected uint32 found uint8 An operand has an incompatible type for this operation.
```

Write `uint32(reading)` to widen the smaller number. Widening to a type that contains the whole original range keeps the exact value.

```ts {file="readings.ts" call="add(1000, 250)" gives="1250"}
export function add(total: uint32, reading: uint8): uint32 {
    return total + uint32(reading);
}
```

## Store fewer bits

A conversion between integer types keeps as many low bits as the destination holds. If the value fits, it stays the same. A number outside the destination range [wraps](arithmetic.md#recognise-overflow). Changing from signed to unsigned can also wrap a negative number.

```ts {file="sample.ts" call="[byte(260), byte(-1)]" gives="[4, 255]"}
export function byte(sample: int32): uint8 {
    return uint8(sample);
}
```

An integer literal that you give directly to a conversion must fit. The programmer has already chosen the destination of that literal.

```ts {file="sample.ts" refused="NUM01"}
export function byte(): uint8 {
    return uint8(260);
}
```

```errors
return uint8(260);
             ^ NUM01 expected uint8 found Integer The numeric literal does not fit the required type.
```

To refuse a measurement that would wrap, use `toUint8` from `common:checked`. This reports an error when the conversion runs. Every integer type has such a function, from `toInt8` and `toUint8` to `toInt128` and `toUint128`.

```ts {file="sample.ts" call="checkedByte(260)" throws="The result does not fit the type"}
import { toUint8 } from "common:checked";

export function checkedByte(sample: int32): uint8 {
    return toUint8(sample);
}
```

## Drop the fractional part

Converting a floating-point measurement to an integer truncates towards zero. It does not round to the nearest integer.

```ts {file="trips.ts" call="[whole(3.9), whole(-3.9)]" gives="[3, -3]"}
export function whole(distance: float64): int32 {
    return int32(distance);
}
```

The whole part must fit. Infinity and NaN cannot become integers. The conversion always reports these errors.

```ts {file="trips.ts" call="distance(256.1)" throws="The value does not fit the type"}
export function distance(metres: float64): uint8 {
    return uint8(metres);
}
```

```ts {file="trips.ts" call="whole(Infinity)" throws="The value does not fit the type"}
export function whole(distance: float64): int32 {
    return int32(distance);
}
```

## Store a measurement in less space

Converting between floating-point types preserves negative zero, both infinities and NaN. A large finite value already stored in a `float64` may become infinite when converted to `float32`.

```ts {file="meter.ts" call="[small(-0), small(Infinity), small(-Infinity), small(NaN), small(1e40)]" gives="[-0, Infinity, -Infinity, NaN, Infinity]"}
export function small(reading: float64): float32 {
    return float32(reading);
}
```

## Keep a fraction when dividing

Convert before dividing. Converting the result of an integer division cannot recover the part already discarded.

```ts {file="mean.ts" call="[mean(11, 2), wholeMean(11, 2)]" gives="[5.5, 5]"}
export function mean(sum: int32, count: int32): float64 {
    return float64(sum) / float64(count);
}

export function wholeMean(sum: int32, count: int32): float64 {
    return float64(sum / count);
}
```

## Round to the nearest floating-point value

An integer converted to a floating-point number rounds directly from the integer. For example, `float32` cannot distinguish 16,777,217 from 16,777,216. Going back to an integer cannot restore the lost bit.

```ts {file="rounded.ts" call="rounded(16777217)" gives="16777216"}
export function rounded(count: int32): int32 {
    return int32(float32(count));
}
```

A conversion between floating-point types rounds to the destination format. A finite `float64` can be too large for `float32` and become infinity. A literal written directly for `float32` must instead fit its range.

```ts {file="scale.ts" call="narrow(1e40)" gives="Infinity"}
export function narrow(amount: float64): float32 {
    return float32(amount);
}
```
