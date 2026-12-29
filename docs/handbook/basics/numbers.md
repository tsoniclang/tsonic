---
title: "Number types and literals"
description: "Choose a whole number for a count or an exact amount in cents. Choose a floating-point type for measurements with fractional parts."
spec: ["VALUES.md", "LANGUAGE.md"]
---

## Write an amount

A literal is a value written directly in the source. An integer literal such as `125` normally has type `int32`. The underscore in `12_500` separates digits for the reader.

```ts {file="postage.ts" call="parcels()" gives="100"}
export function parcels(): int32 {
    const budget = 12_500;
    const postage = 125;
    return budget / postage;
}
```

A decimal point or an exponent gives a [floating-point](#measure-a-fraction) literal. The default is `float64`. TypeScript uses `number` for these different jobs. Tsonic names the size and the kind of each number.

Without a type on either side of a calculation, two integer literals use `int32`. A decimal point or an exponent on either side selects `float64`.

```ts {file="portions.ts" call="portions()" gives='"2 trays, 2.5 trays by weight"'}
export function portions(): string {
    const full = 5 / 2;
    const measured = 5 / 2.0;
    return `${full} trays, ${measured} trays by weight`;
}
```

An expected result type can reach both sides of a built-in calculation on literals. For [bit operations](bits.md) it reaches both operands, including a choice between values. For a shift or integer power it reaches the left operand. The count or exponent uses `uint32`.

```ts {file="flags.ts" call="[flags(true, 2), flags(false, 2)]" gives="[130, 2]"}
export function flags(urgent: boolean, others: uint8): uint8 {
    return ((urgent ? 1 : 0) << 7) | others;
}
```

## Choose a range

A bit is one binary digit. With eight bits there are 256 possible values. An unsigned type uses them all for zero and positive numbers. A signed type also holds negative numbers.

| Signed type | Smallest | Largest | Unsigned type | Largest |
| --- | ---: | ---: | --- | ---: |
| `int8` | −128 | 127 | `uint8` | 255 |
| `int16` | −32,768 | 32,767 | `uint16` | 65,535 |
| `int32` | −2,147,483,648 | 2,147,483,647 | `uint32` | 4,294,967,295 |
| `int64` | −9,223,372,036,854,775,808 | 9,223,372,036,854,775,807 | `uint64` | 18,446,744,073,709,551,615 |

The signed 128-bit type covers −2^127 through 2^127 − 1.
The unsigned type covers zero through 2^128 − 1.

```ts {file="wide-count.ts" call="beyond64()" gives="true"}
import { int128, uint128 } from "lang:numbers";

export function beyond64(): boolean {
    const debt: int128 = -18_446_744_073_709_551_616;
    const count: uint128 = 18_446_744_073_709_551_616;
    return debt < 0 && count > 0xffff_ffff_ffff_ffff;
}
```

Unsigned types start at zero. The ranges stay the same on every target. A destination gives a literal its type, including the minus sign of a negative value. Parentheses around a literal do not give it a default type.

```ts {file="limits.ts" call="coldest()" gives="-128"}
export function coldest(): int8 {
    return -(128);
}
```

A literal must fit. The compiler does not increase the width of a variable to make room.

```ts {file="sensors.ts" refused="NUM01"}
export function sensors(): uint8 {
    return 256;
}
```

```errors
return 256;
       ^ NUM01 expected uint8 found Integer The numeric literal does not fit the required type.
```

Without an explicit type, `const big = 3_000_000_000` also gives NUM01 because the default type is `int32`.

Use a wider type when each value must include 256. For a large identifier, write the type on the variable itself. The digits are read exactly. Here the last digit matters because converting the identifier to `float64` would round it away.

```ts {file="invoice.ts" call="invoice()" gives="9007199254740993n"}
export function invoice(): uint64 {
    const id: uint64 = 9_007_199_254_740_993;
    return id;
}
```

The `n` in the displayed result marks a large integer in the example output. Do not add it to the Tsonic literal.

## Use other bases

Use `0b` for binary, `0o` for octal and `0x` for hexadecimal. An underscore belongs between digits. Write the leading zero and the letter together.

```ts {file="labels.ts" call="equalCodes()" gives="true"}
export function equalCodes(): boolean {
    const binary: uint8 = 0b1111_0000;
    const octal: uint8 = 0o360;
    const hex: uint8 = 0xf0;
    return binary === octal && octal === hex;
}
```

## Measure a fraction

The exponent counts powers of ten. `1.25e3` means 1,250. A typed result can ask for `float32` instead of the default `float64`. Neither type can represent every decimal fraction exactly.

```ts {file="lengths.ts" call="metres()" gives="1.25"}
export function metres(): float64 {
    const millimetres = 1.25e3;
    return millimetres / 1000;
}
```

A `float32` has 24 binary digits of precision, including its leading digit. A `float64` has 53. Arithmetic rounds to the nearest value the type can hold. An exact tie goes to the value whose last binary digit is zero.

A target may calculate `a * b + c` in one operation. Another may round the product before adding `c`. Do not rely on the last digits being the same across targets. A function from a native package follows that package's rounding rules. The [platform libraries](../libraries/globals.md) keep their own rounding rules on each target.

```ts {file="readings.ts" call="lostStep()" gives="true"}
export function lostStep(): boolean {
    const samples: float32 = 16_777_216;
    return samples + 1 === samples;
}
```

## Store a fraction in 16 bits

`float16` has five exponent bits and ten fraction bits. Its largest finite value is 65,504. `bfloat16` has eight exponent bits and seven fraction bits. Use it when exponent range matters more than precision. Both are available on the host. [Device calculations](../gpu/values.md) can require a feature check.

A literal takes these types only when requested. Converting an existing number rounds directly to the destination format. An intermediate conversion to `float32` can change which side of a midpoint the original value falls on.

Both formats represent one half exactly.

```ts {file="halves.ts" call="sum()" gives="1"}
import { bfloat16 } from "lang:numbers";

export function sum(): float32 {
    const left: float16 = 0.5;
    const right: bfloat16 = 0.5;
    return float32(left) + float32(right);
}
```

## Read a very small measurement

The smallest nonzero magnitudes are called subnormal values. They have fewer significant digits. Smaller magnitudes may round to zero. Here `1e-45` stays positive in `float32`, but `1e-46` rounds to zero.

```ts {file="signal.ts" call="weakSignals()" gives="true"}
export function weakSignals(): boolean {
    const faint: float32 = 1e-45;
    const lost: float32 = 1e-46;
    return faint > 0 && lost === 0;
}
```

At the other end, a literal that would round to infinity is an error. Choose a wider type or a different unit.

```ts {file="signal.ts" refused="NUM01"}
export function large(): float32 {
    return 1e40;
}
```

```errors
return 1e40;
       ^ NUM01 expected float32 found Float The numeric literal does not fit the required type.
```

```ts {file="signal.ts" call="large()" gives="1e40"}
export function large(): float64 {
    return 1e40;
}
```

## Give an existing number another type

An integer literal can take its type from an argument or result. A variable already has a type. Use a [conversion](conversions.md) to turn an existing number into another kind.

```ts {file="crates.ts" refused="NUM01"}
export function crates(): int32 {
    return 4.0;
}
```

```errors
return 4.0;
       ^ NUM01 expected int32 found Float The numeric literal does not fit the required type.
```

An exponent in `1e3` makes the literal floating-point too, so a destination of `int32` gives NUM01.

A point makes `4.0` a floating literal even though it denotes a whole number. Use `4` for an integer, or convert a measurement whose fractional part you want to discard.

```ts {file="crates.ts" call="crates(4.75)" gives="4"}
export function crates(measured: float64): int32 {
    return int32(measured);
}
```

## Read an electricity meter

A meter labels each reading with a large serial number. The energy counter is a whole number of watt-hours. Use a floating-point number for the difference in kilowatt-hours. Keep the serial number as an integer so the printed label stays exact.

```ts {file="meter.ts" call="report()" gives='"9007199254740993 used 2.75 kWh"'}
type Reading = {
    meter: uint64,
    wattHours: uint32
};

function usage(first: Reading, last: Reading): float64 {
    if (first.meter !== last.meter) {
        throw new Error("Different meters");
    }
    if (last.wattHours < first.wattHours) {
        throw new Error("Counter went backwards");
    }

    const difference = last.wattHours - first.wattHours;
    return float64(difference) / 1_000.0;
}

export function report(): string {
    const number: uint64 = 9_007_199_254_740_993;
    const morning: Reading = { meter: number, wattHours: 12_250 };
    const evening: Reading = { meter: number, wattHours: 15_000 };

    const used = usage(morning, evening);
    return `${number} used ${used} kWh`;
}
```
