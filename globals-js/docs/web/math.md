## js:globals

### Math constants and complete functions

[Scope](../scope.md) lists the complete class. The constants, rest
parameters and scalar functions below use the platform number rules.
`Math.round` takes the nearer integer and breaks a tie towards positive
infinity on both targets.

```ts
export class Math {
    private constructor();
    static readonly E: float64 = 2.718281828459045;
    static readonly LN10: float64 = 2.302585092994046;
    static readonly LN2: float64 = 0.6931471805599453;
    static readonly LOG10E: float64 = 0.4342944819032518;
    static readonly LOG2E: float64 = 1.4426950408889634;
    static readonly PI: float64 = 3.141592653589793;
    static readonly SQRT1_2: float64 = 0.7071067811865476;
    static readonly SQRT2: float64 = 1.4142135623730951;

    static min(...values: Slice<float64>): float64;
    static max(...values: Slice<float64>): float64;
    static hypot(...values: Slice<float64>): float64;

    static acosh(x: float64): float64;
    static asinh(x: float64): float64;
    static atanh(x: float64): float64;
    static clz32(x: int32): int32;
    static expm1(x: float64): float64;
    static fround(x: float64): float64;
    static imul(x: int32, y: int32): int32;
    static log1p(x: float64): float64;
    static random(): float64;
}
```

**JavaScript behavior.** Constants have the IEEE-754 values of JavaScript: `E`, `LN10`,
`LN2`, `LOG10E`, `LOG2E`, `PI`, `SQRT1_2`, `SQRT2`. `clz32` applies the
JavaScript 32-bit unsigned conversion to its `int32` input and returns the
leading-zero count 0-32. `imul` applies the 32-bit integer conversion to both
inputs, multiplies modulo 2^32 and returns the signed `int32` result. `fround`
rounds to the nearest binary32 value and returns it as `float64`. `log1p`,
`expm1`, `acosh`, `asinh`, `atanh` follow JavaScript edge behavior for `NaN`,
infinities, zero and out-of-domain inputs. `random` returns a non-negative
`float64` below 1 from the platform PRNG; no seed or distribution beyond the
standard is offered. `min`/`max` propagate `NaN` and preserve signed-zero
selection as JavaScript does; empty `min` is `Infinity` and empty `max` is
`-Infinity`. `hypot` computes the root of the sum of squares without
unnecessary overflow; empty `hypot` is 0. All functions preserve `NaN`,
infinities and signed zero as in JavaScript. In particular `pow(1, NaN)`
and `pow(-1, Infinity)` give `NaN` on JavaScript. Native targets use their own math
functions. See [target differences](../differences.md) for examples.

**Ownership and errors.** All inputs and results are scalar numbers or a
`Slice<float64>` of immediate scalars for the duration of the call. Nothing is
retained by the implementation. `random` has no reproducibility guarantee.

**JavaScript implementation.** Constants, int32 multiplication and
rounding through float32 use ordinary Tsonic. Import the scalar
functions of JavaScript Math through `./math/operations.js`. Check
the count of leading zeros is integral and in 0 through 32. Never
declare a host call infallible or nonreentrant. The reader copies just
the selected slice for min, max and hypot. Pass bounded groups to the
host to avoid its argument limit. Keep empty-list results, signed
zero, infinities and NaN. Check large lists, subranges, special values
and 32-bit rounding.

**Language dependencies.** Static readonly constants require constant
initializers and are supported. Rest parameters accept zero or more numbers.

### Number

```ts
export class Number {
    private constructor();
    static readonly EPSILON: float64 = 2.220446049250313e-16;
    static readonly MAX_VALUE: float64 = 1.7976931348623157e308;
    static readonly MIN_VALUE: float64 = 5e-324;
    static readonly MAX_SAFE_INTEGER: float64 = 9007199254740991;
    static readonly MIN_SAFE_INTEGER: float64 = -9007199254740991;
    static isFinite(value: float64): boolean;
    static isInteger(value: float64): boolean;
    static isNaN(value: float64): boolean;
    static isSafeInteger(value: float64): boolean;
}
```

`src/math.ts` owns both classes. The predicates take a number without
coercion, are total and keep nothing. Check both safe-integer limits, their
next neighbors, fractions, negative zero, infinity and NaN. Each static
constant has a constant initializer. No boxed Number object, string coercion or
mutable static field is exposed.


**Required checks.** constants, clz32 edges, imul overflow, fround precision,
log1p small, expm1 small, hyperbolics, random range, min max rest, hypot
overflow, signed zero.

### Files of math

- `contract/cases/math/constants.out`, `contract/cases/math/constants.ts`
- `contract/cases/math/host-operations.out`, `contract/cases/math/host-operations.ts`
- `contract/cases/math/limits.out`, `contract/cases/math/limits.ts`
- `contract/cases/math/min-max-rest.out`, `contract/cases/math/min-max-rest.ts`
- `contract/cases/math/operations.out`, `contract/cases/math/operations.ts`
- `contract/cases/math/roots-and-rounding.out`, `contract/cases/math/roots-and-rounding.ts`
- `src/math/operations.js`, `src/math/operations.d.ts`, `src/math.ts`
