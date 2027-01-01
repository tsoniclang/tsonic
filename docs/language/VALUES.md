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
`+` joins two strings. A template joins strings, booleans, numbers and
[named scalar values](#named-scalar-types).
No other value becomes a string by itself, and a string never becomes
another value by itself. There is no order by `<`, no length and no
index. `compare` orders by characters. A `Position` is a copyable native
offset. It holds no text or loan. `p.compare(q)` compares positions by offset. Use
`text.code(p)`, `text.next(p)`, `text.previous(p)` and `text.after(p, part)`
with the text that supplied `p`. A supplied position past the end or
inside a scalar fails with a report. The receiver cannot detect use with
another text if that offset is valid there. `text.at8(n)` and `text.at16(n)`
return `null` for an invalid numeric offset. `text.trim()` returns an owned
string. [Text](../handbook/basics/strings.md) gives the other operations.

## Named scalar types

```ts
import { comptime, where } from "lang:comptime";

function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
function inRange(n: int32, low: int32, high: int32): boolean {
    return low <= n && n <= high;
}

type Month = uint8 & where<isMonth, _>;
type Between<Low extends comptime<int32>, High extends comptime<int32>> =
    int32 & where<inRange, _, Low, High>;

const january = Month(1);
const fifth = Between<1, 12>(5);
function fromInput(n: uint8): Month { return Month(n); }
```

An alias can name a number type, `char`, `boolean` or `string` refined by
one [where check](GENERICS.md#where-checks). The base is the scalar type
itself after expanding aliases. A refinement is a distinct type. Its
identity consists of the base and the selected call with its ordered
inputs. Each `_` stands for the same base value. Write it at least once.
All other inputs are static values. A type description cannot be an input
here because the same call must work at run time. The rules for checking
the call at the declaration apply even when every use is constant.

Two names denote the same type if these identities agree after substitution.
For example, `type CalendarMonth = Month` preserves both conversions.
`Between<1, 12>` and `Between<0, 11>` differ even for the value 5.
Two different predicates with identical bodies also give different types.

### Construction and extraction

Only the success of the written conversion from the base introduces a
value. Every other use of the type must receive an existing value of it.
Passing, returning, assigning or copying one preserves its type and does
not run the check again. In particular `const m: Month = 5` is an error.

- `Month(x)` takes one argument checked against `uint8` by the ordinary
  argument rules. A literal must fit before the check. The argument of
  `Between<1, 12>(x)` is checked against `int32`.
- For a [known scalar](GENERICS.md#constant-expressions), require success
  during compilation. Close static parameters before asking for the
  answer. Keep exactly the value that passed the check. There is no
  second check in the running program. `Month(13)` gives
  `isMonth(13) returned false` at the call.
- Otherwise evaluate the argument in place once and keep that value
  for every `_` and for the result. Call the function once with the
  written inputs. True returns the kept value as the named type.
  False throws an ordinary `Error` with the same message as the constant
  failure, using the actual inputs. An error thrown by the predicate
  passes through unchanged. Ordinary effects, failure and cleanup rules
  apply. In `fromInput(13)` the parameter is an ordinary input, so the
  error occurs when the call runs.
- `uint8(m)` reads the base of a Month. Only its exact base can be read
  this way. [`base(m)`](GENERICS.md#bounds-on-a-base) names that same read
  when the base is inferred. There is no representation change, allocation
  or check.
  In particular `string(c)` for a named string follows the usual
  implicit copy rules for strings. The result gives no mutable access
  to the original value. `boolean(c)` reads a named boolean in the
  same way. Neither operation converts an unrelated value. For example,
  `string(5)` and `boolean(0)` are errors.

A named type has the size and representation of its base and follows its
implicit copy, `Copy`, `Clone`, `Send` and `Sync` rules. It has no default
or zero construction, even if its predicate accepts zero. It is never
`Plain`. Two values of the same named type support `===` and `!==` with the
base comparison. A template displays the base value, using the character
itself for a named `char`. No other base operation follows. For example,
`m === 1`, `m + m`, a loan as `mut<uint8>` and passing a Month to a
parameter of type `uint8` all fail. Use `uint8(m)` for a numeric operation.
Use a Month directly as a [key](#keys-of-named-types).

The [external boundary](BOUNDARIES.md#named-values) cannot supply unchecked
values. At compile time `ast<Month>()` gives a `RefinedType` whose `base`
refers to `uint8`. The reference to Month remains distinct from the
reference to its base.

### Keys of named types

```ts
import { Map } from "common:collections";
import { where } from "lang:comptime";

function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;

function price(): float64 {
    let prices = new Map<Month, float64>();
    const january = Month(1);
    prices.set(january, 9.5);
    for (const entry of prices) {
        const month: Month = entry.key;
        if (month === january) return entry.value;
    }
    return 0.0;
}
```

A collection accepting a key by its [base](GENERICS.md#bounds-on-a-base)
accepts a named key over that same base. The `Key` bound exported by
`common:collections` admits strings, booleans and integers this way.
Floating values and characters remain outside this set, including named
ones. Equality, hashing and any ordering used by the collection follow
the base. Iteration still follows the collection's own order.

The key type is invariant. `prices.set(3, 9.5)` and
`prices.set(uint8(3), 9.5)` both fail. A `Map<uint8, float64>` cannot
replace this map. Stored and returned keys keep their checked identity.
No check runs during hashing, insertion, lookup or iteration of an
existing key.

The public [`base` bound and read](GENERICS.md#bounds-on-a-base) are
available to every collection author. The public `hash(k)` accepts a
`K extends Key` and gives the same hash as its base under the same seed.
It does not change the key type.

#### Existing uses of Key

`Key` is now a condition. Existing `K extends Key` declarations using
storage, copying, equality and hashing keep their spelling. Two kinds
of uses need a change.

- For a stored value, such as `const k: Key = 5`, name the actual
  union `string | boolean | Integers`. This also applies to a field,
  parameter, result, type argument, type test or alias requiring a value
  type. `Integers` remains the exported union of integer types.
- A body relying on the exhaustive members of the old bound, including
  an overload selected for each member or a switch covering just those
  members, must either keep the explicit ordinary bound or read
  `base(k)` for that operation. A computed base result cannot be returned
  as K. Returning or copying an existing K is valid.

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
- Integer width W is 8, 16, 32, 64 or 128. Signed range is −2^(W−1) through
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

A **fault** takes a language error exit with cleanup. A fault reached in
required evaluation invalidates compilation. An untaken branch does not
raise a fault. Static validity checks, including the check for integer
overflow on constant operands, apply to every typed operation.

| Operation | Required inputs | Result and edge behavior |
| --- | --- | --- |
| Integer `+ - *`, unary minus | One selected integer type | Exact when representable. Otherwise apply [integer overflow](#integer-overflow). Unary plus preserves the value. |
| Integer `**` | An integer type and a `uint32` exponent | The mathematical power with the same overflow rule as multiplication. Exponent zero gives 1, including for base zero. |
| Integer `/ %` | Same type | Divide toward zero; remainder has dividend sign or zero. Zero divisor faults. Signed minimum divided by −1 yields minimum and the remainder is zero. Avoid executing a native undefined/throwing division in that case. |
| Bit operations | Matching integer types; `~` unary | Exactly W bits. Left shift discards high bits. Right shift extends sign only for signed input. `>>>` fills with zeros in the width W of its left side and has the type of it, so `int32(-1) >>> 28` is 15 and `int32(-1) >>> 0` is −1. Count is `uint32` in [0,W); known invalid constant counts are errors, dynamic invalid counts fault. No count masking. |
| Float `+ - * / %` and unary signs | Matching float types | IEEE behavior including infinities and NaN; remainder uses truncated quotient semantics (finite nonzero divisor, sign of dividend), not nearest-even quotient. Infinite dividend or zero divisor gives NaN. Finite dividend modulo infinity is the dividend. |
| Float `**` | Matching float types | The power function of the platform. The last digits, and the result for `1 ** NaN` and for ±1 with an infinite exponent, can differ between platforms, so a program must not rely on them. For the same reason the compiler does not work it out: in a value that has to be known at compile time it is refused like a call of an external function. |
| `===` and `!==` | Same scalar type, same named scalar type, compatible identity types or absence test | Numeric equality at the actual type. Both zeros compare equal; NaN never equals itself. Identity comparison observes the same live object, not address order. String/boolean as specified. No aggregate bitwise equality. |
| `< <= > >=` | Same numeric type | Boolean; all ordered comparisons with NaN false. No silent signed or float conversion. |
| Boolean logic | `boolean` | `!` negates; logical AND and OR are conditional, not overloads. |

## Integer overflow

An ordinary integer addition, subtraction, multiplication, negation or
power overflows when its mathematical result is outside the selected type.
This includes the arithmetic step of an update. It does not change the
order of evaluation or the point at which the new value is stored.

* If every operand is a [constant](GENERICS.md#constant-expressions),
  reject overflow at the operation. Check each intermediate result, also
  in run-time code and in an arm that may never execute. If the operands
  depend on a generic instance, [check each instance that keeps the
  operation](GENERICS.md#constant-expressions). The sign of a signed
  minimum literal belongs to its formation.
* Required evaluation also rejects any ordinary overflow it encounters
  while executing a calculation. Folding must preserve these checks.
* Otherwise the target and build determine what happens on overflow. A
  program must not rely on a particular value, continued execution or a
  catchable error. A native compiler can also reject overflow that it
  proves by further propagation, for example through a mutable local.
  Overflow never permits unsafe access to memory.

For example, `const n: int8 = 127;` makes `n + 1` invalid even in
`flag ? n + 1 : 0`. For a parameter `n: int8`, `n + 1` is valid and has
target-dependent behavior at 127. Division, remainder, shifts, conversions
and user-defined operator bodies retain their own rules.

## Explicit integer operations

Choose wrapping or checking at each operation. Arguments keep their own
arithmetic and are evaluated once in source order. In `add(a, b * c)`
the choice for the addition does not extend to the product.

| Language declaration in `lang:arithmetic` | Re-export in `common:wrapping` | Result in T |
| --- | --- | --- |
| `wrappingAdd` | `add` | a + b |
| `wrappingSubtract` | `subtract` | a − b |
| `wrappingMultiply` | `multiply` | a × b |
| `wrappingNegate` | `negate` | −a |
| `wrappingPower` | `power` | a raised to n, with exponent zero giving 1 |

Here a and b have the same integer type T and n has type `uint32`.
T can be any of the ten integer types or a parameter bounded by a set
of them. The usual rules for literals apply. There is no promotion or
user operator selection. Keep the low W bits of the mathematical result
and interpret them with the signedness of T, also in a constant expression.
An out-of-range literal such as `uint8(256)` remains invalid.

Any module can import or re-export these operations under any name.
`common:wrapping` also exports an ordinary `Wrapping<T>` class with a
read-only `value: T`. Its [operator methods](GENERICS.md#operator-bounds)
implement `Add`, `Subtract` and `Multiply` on two values of the same
`Wrapping<T>`. The result holds the corresponding wrapped value.
A generic function using those bounds can therefore request wrapping
by choosing its argument type.

Use [checked functions](../handbook/basics/arithmetic.md#stop-on-overflow)
from `common:checked` where overflow must raise a language error.

```ts
import { add as cycle } from "common:wrapping";
import { add as checked } from "common:checked";

function tick(n: int8): int8 { return cycle(n, 1); }
function count(n: int8): int8 { return checked(n, 1); }
```

For 127, `tick` returns −128 and `count` raises an overflow error.

## Power syntax

`**` goes from right to left: `2 ** 3 ** 2` is `2 ** (3 ** 2)`. A sign, `!`, `~`
or `await` directly before the left side is refused, as in TypeScript: write
`(-x) ** 2` or `-(x ** 2)`.

## Explicit numeric conversions

The [vector library](../../libs/packages/simd/design/LLD.md) applies these conversions
to each element of a cast. The SIMD contract specifies reduction order, saturation and
when a floating multiply and add may fuse.

The canonical scalar call `D(x)` requires exactly one numeric source. A
bare integral token going directly into `D` must fit its requested integer
destination; use an established source to intentionally narrow. An explicit
integer conversion of a floating token first types it as a float using its
default. No conversions between boolean, string, identity and numbers.

A type parameter can be the destination. The body must admit the same
conversion for every choice of the destination and the source allowed by
their bounds. Occurrences of one parameter use the same choice. A conversion
that can fail for any choice can fail in the generic body. Each instance
uses the ordinary conversion and its failure rules.

```ts
function digit<I extends uint32 | uint64 | uint128>(code: uint32): I {
    return I(code - 48);
}
```

For `I extends float32 | uint32`, `I(3.7)` rounds the digits directly to
`float32` in one instance. In the other it converts the default float
to `uint32`, yielding 3. For `I extends int8 | uint8`, `I(128)` is refused
in the body because 128 does not fit `int8`. An established `int32` source
of value 128 can be converted to either destination.

| Established source | Destination | Rule |
| --- | --- | --- |
| Integer | Integer | Preserve the value if representable. Otherwise keep the low bits of the destination width and interpret them with its signedness. For an error use a function such as `toInt8` from `common:checked`. Widening is also explicit. |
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
