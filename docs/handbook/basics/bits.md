---
title: "Bits and shifts"
description: "Store several yes or no choices in one integer. A mask picks out the bits that belong to one choice."
spec: ["VALUES.md"]
---

## Mark and test a choice

Each digit of a [binary literal](numbers.md#use-other-bases) represents one bit. In the number `0b0010` the second bit from the right is set. Use `|` to set it in a group of choices. Use `&` to keep just the bits shared by two numbers.

```ts {file="badges.ts" call="[canPrint(1), canPrint(3)]" gives="[false, true]"}
export function canPrint(flags: uint8): boolean {
    const printing: uint8 = 0b0010;
    return (flags & printing) !== 0;
}
```

The result of `&` is a number. Compare it with zero to get a [boolean](comparisons.md). Both numbers must have the same integer type.

## Set, clear and toggle

`~` reverses every bit in its operand. Combining `&` with a reversed mask clears the selected bits. `^` reverses just the bits set in its mask.

```ts {file="flags.ts" call="[enable(1), disable(3), toggle(3)]" gives="[3, 1, 1]"}
export function enable(flags: uint8): uint8 {
    return flags | 2;
}

export function disable(flags: uint8): uint8 {
    return flags & ~2;
}

export function toggle(flags: uint8): uint8 {
    return flags ^ 2;
}
```

## Shift a field into place

`<<` shifts bits left and puts zeroes at the right. Bits shifted past the highest position disappear. A shift count is a `uint32`. The result keeps the type of the left operand.

```ts {file="byte.ts" call="[high(3), high(16)]" gives="[48, 0]"}
export function high(value: uint8): uint8 {
    return value << 4;
}
```

Use `shiftLeft` from `common:checked` to report the loss of a number that would no longer fit after a left shift.

```ts {file="byte.ts" call="high(16)" throws="The result does not fit the type"}
import { shiftLeft } from "common:checked";

export function high(value: uint8): uint8 {
    return shiftLeft(value, 4);
}
```

## Choose how to fill the left side

For a signed value, `>>` fills new positions with the sign bit. `>>>` always fills them with zeroes. Both kinds fill with zeroes for an unsigned type. The zero-filling operation keeps the width and signedness of its input.

```ts {file="bits.ts" call="[signed(-2), zeroFilled(-2)]" gives="[-1, 127]"}
export function signed(value: int8): int8 { return value >> 1; }
export function zeroFilled(value: int8): int8 { return value >>> 1; }
```

## Keep the count below the width

In an eight-bit number the valid counts are 0 through 7. A known count of 8 fails during compilation.

```ts {file="mask.ts" refused="NUM04"}
export function mask(): uint8 {
    return 1 << 8;
}
```

```errors
return 1 << 8;
            ^ NUM04 expected 7 found 8 The shift count is outside the operand width.
```

A count supplied at run time is checked then. There is no reduction of the count to fit the width.

```ts {file="mask.ts" call="mask(8)" throws="The shift count is out of range"}
export function mask(position: uint32): uint8 {
    return 1 << position;
}
```

## Pack two readings into a byte

A small sensor uses four bits per reading. Reject values larger than 15 before shifting. The lower half uses mask 15, which has its four lowest bits set. The upper half moves down by four positions when read.

```ts {file="sensor.ts" call="readings(10, 3)" gives='"10 and 3"'}
function valid(reading: uint8): boolean {
    return reading <= 15;
}

function pack(left: uint8, right: uint8): uint8 {
    if (!valid(left) || !valid(right)) {
        throw new Error("Reading exceeds four bits");
    }
    const upper = left << 4;
    return upper | right;
}

function first(packet: uint8): uint8 {
    return packet >> 4;
}

function second(packet: uint8): uint8 {
    return packet & 15;
}

export function readings(left: uint8, right: uint8): string {
    const packet = pack(left, right);
    const a = first(packet);
    const b = second(packet);
    return `${a} and ${b}`;
}
```
