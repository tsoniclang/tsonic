# Numbers

## The types

| Type | Smallest | Largest |
| --- | --- | --- |
| `int8` | -128 | 127 |
| `int16` | -32,768 | 32,767 |
| `int32` | -2,147,483,648 | 2,147,483,647 |
| `int64` | -2<sup>63</sup> | 2<sup>63</sup> - 1 |
| `uint8` | 0 | 255 |
| `uint16` | 0 | 65,535 |
| `uint32` | 0 | 4,294,967,295 |
| `uint64` | 0 | 2<sup>64</sup> - 1 |

`float32` and `float64` are the usual IEEE formats. A `float32` calculation is rounded to `float32` after every operation.

## Writing a number

A literal takes the type that is expected where it appears. If nothing is expected, a whole number is an `int32` and a number with a point or an exponent is a `float64`.

```ts compiles
export function example(): void {
    const a = 10;             // int32
    const b = 10.0;           // float64
    const c: uint8 = 10;      // uint8
    const d: uint32 = 0xff_ff;
    const e: uint8 = 0b1010;
}
```

A literal that does not fit is an error.

```ts fails NUM01
export function example(): uint8 {
    return 256;
}
```

```errors
return 256;
       ^ NUM01 expected uint8 found Integer The numeric literal does not fit the required type.
```

## Overflow

Integer `+`, `-` and `*` wrap around at the size of the type.

```ts run [up(127), down(0)] = [-128, 255]
export function up(x: int8): int8 { return x + 1; }
export function down(x: uint8): uint8 { return x - 1; }
```

`checked(...)` throws instead. It applies to the arithmetic written inside the parentheses. It does not reach into functions that are called there.

```ts run [up(126), (() => { try { up(127) } catch { return "threw" } })()] = [127, "threw"]
export function up(x: int8): int8 { return checked(x + 1); }
```

## Division

Integer division drops the fraction, rounding toward zero. Dividing an integer by zero throws. Dividing a floating point number by zero gives infinity or NaN.

```ts run [divide(7, 2), divide(-7, 2), ratio(1, 0)] = [3, -3, Infinity]
export function divide(a: int32, b: int32): int32 { return a / b; }
export function ratio(a: float64, b: float64): float64 { return a / b; }
```

## Powers

`**` raises to a power, and goes from right to left. An integer has a `uint32` as its exponent, and the result wraps as that of `*` does. A float has a float of the same type. A sign on the left needs parentheses.

```ts run [cube(3), square(-4)] = [27, 16]
export function cube(x: int32): int32 { return x ** 3; }
export function square(x: int32): int32 { return (-x) ** 2; }
```

```ts fails NUM01
export function root(): float64 {
    const r = 2 ** 0.5;
    return r;
}
```

```errors
const r = 2 ** 0.5;
               ^ NUM01 expected uint32 found Float The numeric literal does not fit the required type. An integer has a uint32 as its exponent. For a float write 2.0 instead of 2.
```

The power of a float is that of the platform. Its last digits can differ between platforms, and a value that the compiler has to know cannot have one.

## Bits

`&`, `|`, `^` and `~` work on integers of the same type. `<<` and `>>` take a `uint32` count, which must be smaller than the number of bits. `>>` keeps the sign of a signed number, and `>>>` fills with zeros. The result has the type of the left side.

```ts run [low(0x1234), halve(-8), top(-1)] = [0x34, -4, 15]
export function low(x: uint32): uint32 { return x & 0xff; }
export function halve(x: int32): int32 { return x >> 1; }
export function top(x: int32): int32 { return x >>> 28; }
```

```ts fails NUM04
export function example(x: int32): int32 {
    return x << 32;
}
```

```errors
return x << 32;
            ^ NUM04 expected 31 found 32 The shift count is outside the operand width.
```

## Converting

Call the type. There are no automatic conversions, even to a larger type.

```ts fails BODY02
export function widen(x: uint32): uint64 {
    return x;
}
```

```errors
return x;
       ^ BODY02 expected uint64 found uint32 The value does not have the type that this place asks for.
```

```ts run [widen(7), cut(300), whole(-2.9)] = [7n, 44, -2]
export function widen(x: uint32): uint64 { return uint64(x); }
export function cut(x: int32): uint8 { return uint8(x); }
export function whole(x: float64): int32 { return int32(x); }
```

Converting to a smaller integer keeps the low bits. Use `checked(uint8(x))` to throw when the number does not fit. Converting a float to an integer drops the fraction, and throws if the result does not fit or the float is NaN or infinite.

Converting a large integer to a float rounds once, directly to the type you asked for.

## Comparing

Both sides must have the same type. NaN is not equal to itself, and `0.0` equals `-0.0`.

```ts fails BODY03
export function same(a: int32, b: float64): boolean {
    return a === b;
}
```

```errors
return a === b;
             ^ BODY03 expected int32 found float64 An operand has an incompatible type for this operation.
```

## Restrictions

- There is no `number` and no `bigint` type.
- Arithmetic takes two numbers of the same type, except that shift counts and the exponents of integer powers are `uint32`.
- `+` [joins two strings](text.md#joining). It never turns a number into a string.
- `++` and `--` are statements and have no value.
- An operation on `uint8` gives a `uint8`. Small types are not widened to `int32` first.
- One function for several number types needs a [type parameter with these types as its bound](../types/generics.md#numbers-of-several-types).
