# js:number

```ts
export function parseFloat(text: string): float64 | null;
export function parseInt(text: string): int64 | null;
export function parseInt(text: string, radix: int32): int64 | null;

export function isNaN(value: float64): boolean;
export function isFinite(value: float64): boolean;
```

On JavaScript, `parseFloat` reads the longest decimal or infinity prefix after leading
whitespace. An overflow gives infinity. A NaN result gives null. The
native call uses the host parser on the program thread. It cannot throw
for a typed string, call the program or retain an input.

On JavaScript, `parseInt` reads a signed integer in radix 2 through 36. Radix zero
or an omitted radix recognizes a hexadecimal prefix, otherwise decimal.
Radix 16 permits the hexadecimal prefix too. An invalid radix or an
empty digit prefix gives null. A magnitude beyond the signed 64-bit
range fails with `ERR_OUT_OF_RANGE`. Tsonic accumulates the magnitude
in unsigned arithmetic to preserve the extra negative value and avoid
rounding through a JavaScript number. The whitespace and line terminators
include U+FEFF and exclude U+0085, following ECMAScript. Empty or all
whitespace input reaches the end cursor and has no digit prefix.

`isNaN` tests numeric NaN. `isFinite` excludes NaN and both infinities.
These predicates and integer parsing use Tsonic and retain no input.
The installed checks cover whitespace, signs, radices, prefixes, both
range ends and overflow, negative zero mapped to integer zero, decimal prefixes, infinity and NaN.

### Files of number

- `contract/cases/number/parsing.out`, `contract/cases/number/parsing.ts`
- `src/number.mjs`, `src/number.rules.json`, `src/number.ts`
