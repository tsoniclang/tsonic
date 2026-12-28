# Values, numbers and alternatives

## What a type means

A type is a declaration with its arguments, not its current representation.
Two independently declared `Point` classes remain different. Aliases are
transparent and do not acquire an operator table or conformance of their own.
Generic applications are invariant. Structural similarity does not authorize
a call. An identity-bearing type is not a subtype of an unrestricted object
type. Value equality is not inferred by walking fields.

Ordinary integers, floating values, booleans and immutable strings can be
copied implicitly. A string is an immutable sequence of Unicode scalar
values. Reject isolated surrogates in literals or imported text, compare
exact sequences without normalization, and do not assume a code-unit width.
`+` joins two strings and a template joins strings, booleans and numbers.
No other value becomes a string by itself, and a string never becomes
another value by itself. There is no order by `<`, no length and no
index: `compare` orders by characters, and a `Position` is a place in
one text. [Text](lld/18-text-and-maps.md) has the operations and their
exact results.

## From token to number

Keep original spelling and span. Parse sign, radix, digits, separators,
decimal point and exponent exactly. A leading sign is a unary operation;
for a directly signed literal include it in the value **before** checking fit.
Parentheses do not force a default. Reject invalid separators, legacy octal,
a suffix selecting a JS runtime carrier, and non-grammar tokens. Decimal,
binary, hexadecimal and explicit octal integers are supported. Only decimal
floating literals. Large exponents cannot cause unbounded allocation:
classify over/underflow against the requested format or report a resource error.

- Integral spelling with no point or exponent has default `int32`. Point or
  exponent has default `float64`. Untyped literals are not a runtime type.
- A single known destination (including a selected operand or parameter)
  supplies the context. Fit an integer exactly to a signed or unsigned range,
  or round the original value directly to the selected float. A floating
  spelling requires floating context or an explicit conversion. A default
  that cannot hold the value is an error, not automatic promotion.
- For two unresolved numeric literals use the common floating default if
  either is a floating spelling, otherwise the integer default. An enclosing
  known numeric result may contextualize a **built-in** literal-only
  expression. The operands of `&`, `|`, `^` and `~` and the left operand
  of a shift and of `**` receive the expected type of the result, whatever their form:
  `return (ready ? 1 : 0) | flags`. It never selects an overload by return type. Once a binding
  or computation has a type, it is not a literal at a subsequent use.
- In `test ? first : second` an expected type takes precedence. Otherwise,
  when just one arm is a numeric literal or a built-in calculation on
  literals alone, it takes the numeric type of the other arm, as beside
  an operator. This includes signs and parentheses. Nested choices resolve
  from the inside out. Two literal arms keep their usual defaults. Both
  arms must fit, even when the test is known.
- Integer width W is 8, 16, 32, 64 or [128](lld/details/01-wide-and-packed.md#1-integer-domains). Signed range is −2^(W−1) through
  2^(W−1)−1, unsigned 0 through 2^W−1. Widths are fixed, never platform
  pointer widths. Exact integer magnitudes never take a binary64 detour.
- `float16` is IEEE binary16 with five exponent bits and ten fraction bits.
  `bfloat16` has eight exponent bits and seven fraction bits. `float32`
  and `float64` are IEEE binary32 and binary64. Each has a distinct type.
  Each operation rounds to its own type, to nearest with ties to even.
  The context and operator rules above apply at every width.
  A target may contract a multiply and an addition or subtraction into
  one operation if that is its default. For example, `a * b + c` may round
  once or twice. Programs must not rely on the last digits across targets.
  This does not change operand evaluation order or permit reassociation.
  Preserve subnormals, signed zero, infinities and NaN. Do not flush
  subnormals to zero. NaN payload bits are not observable. A finite
  literal overflowing to infinity is rejected. Underflow rounds normally.
  Literal and explicit conversions keep the rules in this document.

```ts
const minimum: int32 = -2147483648;
const ticket: uint64 = 9_007_199_254_740_993;
const small: int16 = 3;
const width = int32(small) + 4;
```

`small + width` is invalid. A context-free `const ticket = 9_007_199_254_740_993;`
also fails: lossless parsing does not mean an arbitrary default type.

## Operator table

All operations here use the same rules in required evaluation, optimized
folding and executable code. A **fault** is a normal language error exit
with cleanup, not host undefined behavior. A fault actually reached in a
required constant invalidates compilation. Do not turn a runtime error into
an error in an unexecuted branch simply because operands are literals.

| Operation | Required inputs | Result and edge behavior |
| --- | --- | --- |
| Integer `+ - *`, unary minus | One selected integer type | Reduce modulo 2^W, interpret using selected signedness. Unary plus preserves. No dependency on a backend debug mode. |
| Integer `**` | An integer type and a `uint32` exponent | As if multiplied that often: modulo 2^W, and 1 for the exponent 0. There is no negative exponent. |
| Integer `/ %` | Same type | Divide toward zero; remainder has dividend sign or zero. Zero divisor faults. Signed minimum divided by −1 yields minimum under wrapping; remainder zero. Avoid executing a native undefined/throwing division in that case. |
| Bit operations | Matching integer types; `~` unary | Exactly W bits. Left shift discards high bits. Right shift extends sign only for signed input. `>>>` fills with zeros in the width W of its left side and has the type of it, so `int32(-1) >>> 28` is 15 and `int32(-1) >>> 0` is −1. Count is `uint32` in [0,W); known invalid constant counts are errors, dynamic invalid counts fault. No count masking. |
| Float `+ - * / %` and unary signs | Matching float types | IEEE behavior including infinities and NaN; remainder uses truncated quotient semantics (finite nonzero divisor, sign of dividend), not nearest-even quotient. Infinite dividend or zero divisor gives NaN. Finite dividend modulo infinity is the dividend. |
| Float `**` | Matching float types | The power function of the platform. The last digits, and the result for `1 ** NaN` and for ±1 with an infinite exponent, can differ between platforms, so a program must not rely on them. For the same reason the compiler does not work it out: in a value that has to be known at compile time it is refused like a call of an external function. |
| `===` and `!==` | Same scalar type, compatible identity types or absence test | Numeric equality at the actual type. Both zeros compare equal; NaN never equals itself. Identity comparison observes the same live object, not address order. String/boolean as specified. No aggregate bitwise equality. |
| `< <= > >=` | Same numeric type | Boolean; all ordered comparisons with NaN false. No silent signed or float conversion. |
| Boolean logic | `boolean` | `!` negates; logical AND and OR are conditional, not overloads. |

`checked(expr)` is a compiler intrinsic requesting overflow detection for
the built-in integer arithmetic and integer conversions lexically in
`expr`. It does not change callee bodies, deferred callbacks or operator
implementations. Overflow there faults instead of wrapping. For left shift
check that multiplication by the selected power of two fits. Remainder
of minimum by −1 is zero even here. Division by zero, shift-count checks,
array bounds and invalid floating conversions are independent of this mode.
Reject a use with no applicable operation. A user function called `checked`
has ordinary call semantics.

```ts
function next(value: int8): int8 {
    return value + 1;
}

function nextChecked(value: int8): int8 {
    return checked(value + 1);
}
```

For 127 these return −128 and raise an overflow fault respectively.
Overflow of a *literal* such as `const wrong: int8 = 128;` is always
invalid; it is not an operation to wrap.

`**` goes from right to left: `2 ** 3 ** 2` is `2 ** (3 ** 2)`. A sign, `!`, `~`
or `await` directly before the left side is refused, as in TypeScript: write
`(-x) ** 2` or `-(x ** 2)`.

## Explicit numeric conversions

The [vector library](lld/target-access/29-simd.md) applies these conversions
to each element of a cast. Part 29 specifies reduction order, saturation and
when a floating multiply and add may fuse.

The canonical scalar call `D(x)` requires exactly one numeric source. A
bare integral token going directly into `D` must fit its requested integer
destination; use an established source to intentionally narrow. An explicit
integer conversion of a floating token first types it as a float using its
default. No conversions between boolean, string, identity and numbers.

| Established source | Destination | Rule |
| --- | --- | --- |
| Integer | Integer | Preserve value if representable; otherwise modulo destination width or checked fault. Widening is also explicit. |
| Integer | Float | Round **once** from the exact integer. |
| Float | Integer | Truncate toward zero; fault if nonfinite or the truncated result is outside range. No saturation. |
| Float | Float | Round in the requested format, preserving sign of zero and IEEE exceptional classes. Finite overflow in a conversion can produce infinity. |

Round from the actual source. For example, `float16(1.0004882812500002)`
rounds up to `1.0009765625`. Rounding first to `float32` would give the
midpoint and the final result would be `1`. For `bfloat16`,
`1.0039062500000002` similarly rounds up to `1.0078125`. A finite
established integer such as `int32(65520)` converts to `float16`
infinity. A literal required to fit directly in `float16` must be finite.

The integer 9,223,372,586,610,589,697 is one above the
midpoint between two adjacent binary32 values. Converting through binary64
first produces the lower result, 9,223,372,036,854,775,808. Direct rounding
produces 9,223,373,136,366,403,584. A backend must preserve the latter.

## Closed alternatives and absence

Flatten union members, expand aliases, canonicalize identical arms, and
use `null` as the only absence case. Members are exact
concrete alternatives or parameters which become closed on substitution.
Do not model a union by arbitrary object membership. No implicit conversion
between numerically similar arms. Identity injection is permitted into a
union containing that exact type; a smaller union can widen by inclusion.
For a concrete supplier without an exact arm, apply the
[interface delivery rule](GENERICS.md#interface-values) before injection.
A literal uses the unique best arm under the literal selection rules.
Reject ambiguous injection. Never drop an owned alternative by widening.

```ts
function label(value: Pair<int32, string> | Pair<int32, boolean> | Pair<int64, boolean>): int32 {
    if (is<Pair<int32, string>>(value)) return 1;
    if (is<Pair<int32, _>>(value)) return 2;
    return 3;
}

function count(value: uint32 | null): uint32 {
    return value ?? 4;
}
```

- `is<P>(x)` evaluates `x` once. A pattern is an exact type or nominal
  application with fixed arguments or whole-argument wildcards. Match after
  substitution by constructor and each non-wildcard argument, not assignability,
  runtime spelling or storage. Nested patterns recurse. No wildcard as a
  standalone type, unresolved existential payload or inference variable.
  Redundant true/false tests retain evaluation of `x`.
- A union at the **root** of P means any of its alternatives. After alias
  expansion and substitution, normalize both the subject and the pattern at
  their union boundaries. Partition the subject's possible arms into those
  matched by at least one pattern arm and the remainder. Count an overlapping
  match only once. This never distributes a union through a nominal type:
  `Box<int32>` matches `Box<_>`, not `Box<int32 | string>`. The latter
  designates one exact application. An empty partition is unreachable.
- A selected arm is a property of a value's **source type**, not the shape
  of its data. `int32(3)` and `float64(3)` in the same union must remain
  distinguishable. Equality to absence and `is` refine stable places on
  true and false edges. A read through a temporary computation refines no
  future call. Join by union, invalidate on overlapping write, transfer,
  exclusive access or possible mutation through an intervening effect.
  A shared, mutating primitive's fresh load is not a stable place. An
  exclusive payload grant depends on the protected case, not on reusing
  a stale read fact; see [Ownership](OWNERSHIP.md).
- A singleton subset supports its exact operations. For several matching
  arms a public field that all of them have with the same type can be read,
  copied and lent for reading, and a function in it can be called. It cannot
  be changed or moved. No method is called through several arms: require
  further narrowing or a declared operation accepting that subset. A branch
  moving an active payload consumes the union, not a copy of the arm.
- `x ?? fallback` evaluates the fallback only for absence; false, ±0 and empty
  text are present. Absence can be injected only into a type admitting it.
  Absence is neither uninitialized storage nor a field moved out of an owner.
  No postfix assertion can make a possibly absent result present.
- A union's legal operations and storage obligations must hold for every
  possible arm. Distinguish the active arm for cleanup. Compiler-only
  narrowing must not allocate a runtime type object. A target may need a
  discriminant for a genuine mixed value, never just to distinguish two
  spellings of absence.

```ts
function project<T>(value: T | int32): int32 {
    if (is<T>(value)) return 0;
    return value;
}
```

All arms contributed by T match, so the remainder can contain only
`int32`. For `project<boolean | string>(true)` the result is zero.
For `project<string>(42)` it is 42. For `project<int32 | string>(42)`
the result is zero and the remainder is empty. The template must be valid
before any of these calls; an unreachable arm after substitution cannot
repair an invalid definition.

See [Generics](GENERICS.md) for overload selection and [Ownership](OWNERSHIP.md)
for why a valid narrowed value might still be unavailable for mutation.
