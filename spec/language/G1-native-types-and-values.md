# G1 — Native types and values

**Tsonic · Frontend specification**

[Language foundations and group index](G0-language-foundations.md)

## Reading a function signature

```ts
declare function readSamples<N extends uint32>(
    microphone: Microphone,
    gain: float32,
): FixedArray<float32, N>;

const samples = readSamples<4>(mic, liveGain);
```

Read this as **“prepare the four-sample version, then use it on this microphone at this gain.”** The compiler knows the result has four elements. It cannot know the sound that will arrive.

| Part | Meaning |
| --- | --- |
| `<T>` in `identity<T>` | Select a type. The argument can be inferred. |
| `<4>` in `readSamples<4>` | Supply an exact value through the same generic syntax. Here the fixed extent requires one nonnegative integer. |
| `(mic, liveGain)` | Supply the actual input values. Neither is required to be known when compiling. |
| `comptime(expression)` | Require the answer before execution. This is different from preparing a version of a function. |

G2 distinguishes type arguments from explicit evaluation. G3 shows how to infer dimensions from an argument’s type. G5 uses a generic type itself, such as `Box` before selecting its element, as an argument.

## 1. Native scalars must remain distinct

```ts
import type { int32 as Count, float64 } from "@tsonic/types";

declare const count: Count;
declare const weight: float64;

function identity<T>(value: T): T {
    return value;
}

declare function classify(value: Count): "integer";
declare function classify(value: float64): "real";

const first = identity(count);
const second = identity(weight);
const kind = classify(second);
```

`first` is `int32`. `second` is `float64`. `kind` is `"real"` whichever overload appears first. A pair of aliases for `number` cannot express that distinction. Width and signedness must survive inference, property reads, generic substitution, unions and overload selection. Knowing that `first` has type `int32` does **not** mean knowing its value.

The same scalar rules apply in generic arguments. `readSamples<4>` checks the exact integer against `uint32`. Reject `readSamples<-1>`, `readSamples<1.5>` and `readSamples<4294967296>` rather than rounding or wrapping them. An existing type constraint alone does not require a single value; the fixed extent in this signature does.

| Scalar family | Example | Required distinction |
| --- | --- | --- |
| Signed and unsigned integers, 8/16/32/64/128 bits | `const minimum: int8 = -128;` | Check the signed value. `256` cannot silently become a `uint8`. |
| Exact wide literals | `const id: uint64 = 9_007_199_254_740_993n;` | Preserve the exact integer, not a rounded floating-point approximation. The same applies to a contextual integer written without `n`. |
| Native-sized integers | `const delta: nativeInt = -8;` and `const size: nativeUint = 4096;` | A size or address-sized difference must fit the selected width. Do not assume 32 or 64 bits. |
| Binary floating point | `const sample: float32 = -0;` | Distinguish `float16`, `float32` and `float64`; preserve negative zero. |
| Explicitly supplied decimal domain | `const price: decimal = 19.99;` | Interpret the written decimal without first rounding it to a binary float. |

### One code unit is not a string

```ts
const separator: char = ":";
declare function kindof(value: char): "unit";
declare function kindof(value: string): "text";
const selected = kindof(separator);
```

**Domain:** `char` is one unsigned 16-bit UTF-16 code unit, including a lone surrogate. This lets a single `"\uD800"` escape round-trip without replacement; a Unicode scalar type could not do that. `selected` is `"unit"`. The empty string, `"AB"` and `"🐈"` do not fit: they contain zero, two and two units respectively. A runtime string needs an explicit conversion that handles failure. An unannotated string literal does not become a `char` by length.

Why keep it? A string alias admits many units; `uint16` would conflate a text unit with a number. A library wrapper would not give a contextual literal the native type. This does **not** prescribe the encoding of ordinary strings or add a grapheme type. A library needing exact UTF-16 string operations must request them explicitly. A target can use a native code-unit type or a 16-bit integer for storage. In either case it must select the text-unit overload and preserve every bit. A native character type excluding surrogates cannot be used directly.

### Conversions are operations

```ts
declare const small: int16;
const widened = int32(small);
const sum = widened + widened;
```

`int32(small)` requests conversion. An assertion with `as` does not convert a value. Nor does `!` insert a check or manufacture a default. Evaluate `next()!` once, keep a possible absence where representable, and diagnose a required native value boundary that cannot represent it. A written runtime guard still runs. The type and overflow behavior of `sum` must follow a source arithmetic rule.

### Choose the operands before computing the result

A literal **spelling** has not yet chosen a numeric type. A typed value has, even if the compiler knows its exact value. Use these rules in order:

1. An expected type on a bare literal (binding, field, parameter or generic slot) checks the written value before any intermediate rounding. Parentheses and a leading sign are part of that literal. An integer slot requires an integral value in range. An explicit conversion instead applies the conversion rule below to the written value directly. The `n` suffix requests an exact integer, not an implicit binary float.
2. For a built-in binary operation, a typed numeric operand supplies the domain for a bare literal on the other side. Check its fit. Otherwise typed operands must have the same domain. A variable, call or computed result is not a bare literal. The destination of the **result** does not change the operation.
3. Without a numeric context, ordinary unsuffixed numeric expressions use `number`, the binary64 domain (`float64`). An unconstrained `n` literal stays an exact `bigint`, not a guess at a fixed width. Neither default silently converts a typed operand from another domain.
4. For competing scalar overloads, discard candidates whose parameter cannot accept the argument. A typed argument keeps its domain. Among fitting candidates for a bare literal, prefer a matching singleton (a parameter permitting just that value), then the literal’s default domain among equally specific candidates. If no candidate is uniquely better across the arguments, require an explicit choice. Never select by declaration order, the smallest fitting width or the desired result type.

```ts
const half = comptime(5 / 2);                        // float64: 2.5
const quotient = comptime(uint32(5) / uint32(2));    // uint32: 2
const bad: int8 = 100 + 100;                         // Reject: binary64 result.
const narrow: int8 = int8(100) + 100;                // int8: -56
```

With the `classify` overloads above, `classify(1)` selects `float64` and `classify(int32(1))` selects `Count`. With just `int16` and `uint16` overloads, `1` is ambiguous. `const count = comptime(uint32(120))` still selects the unsigned domain. It does not become an untyped `120`. Similarly `const bad: uint8 = 1.5` is invalid, while `uint8(1.5)` explicitly requests truncation and gives one.

### Literal types in aliases

Keep the exact written numeral in a **type expression** until it first needs a domain. Naming a literal, grouping it, forming a union of literals, projecting a declared literal field, or forwarding it through an unconstrained type alias is not a numeric choice. Resolve such a literal at the consuming type position, including a constrained argument or contextual field. Fit each alternative before checking whether one value is required. With no selecting context at a value boundary or a domain-sensitive comparison use the ordinary default. Inside one constraint with several candidate numeric domains use the same fit and default preference; an unresolved tie is an error.

```ts
type Four = 4;
type Choice = Four | 8;
type Width<Size extends uint32> = Size;
type ExactWidth = Width<Four>;
type Row = FixedArray<uint8, Four>;
const ordinary = 4;
type Wrong = FixedArray<uint8, typeof ordinary>;
```

`Row` has four elements. `Width<Choice>` satisfies the constraint but does not select one extent. `ExactWidth` has already selected `uint32`: using it where `int32` is required fails, even though four fits. `Wrong` fails because the binding selected binary64. A type query of a checked value, an inferred argument from a typed operand and a computed result are never new bare literals. A generic constraint on an object can give its literal fields context, as in G2's `AudioBlock`. An already typed field cannot be reinterpreted that way.

The use fixes the domain, not the first request to inspect an alias. For example `Four` can independently supply a signed and an unsigned literal type in two constrained applications. Aliasing or importing either completed application preserves its choice. Preserve the open literal expression on the declaration, and the resulting typed value at each application. Never intern all the uses by the alias alone.

### Equality of values versus identity of static inputs

Exact inputs may share a checked answer only when interchanging them preserves the answer. This is **not** the test performed by live `===`. For example:

```ts
function reciprocal<X extends float64>() {
    return comptime(1 / comptime<X>());
}
const positive = reciprocal<0>();
const negative = reciprocal<-0>();
```

The first result is positive infinity; the second is negative infinity. Both input zeros compare equal. Nevertheless their singleton types and the two specialization requests are distinct. A live equality test against zero cannot prove its sign. Never use numeric equality alone to intern literal types, reduce a union, route a singleton overload or reuse a static answer. Integer zero has no sign. For floating operations whose contract specifies only NaN, keep one NaN classification per domain, not a new type for every calculation or a promised payload. A bit-preserving operation needs its own established bits; a NaN classification cannot supply them.

The same distinction applies to non-numeric inputs: equivalent result types may still come from different constructor arguments (G5) or supply different orders to `fieldsof` (G2). Preserve those inputs at their uses without making ordinary structural types nominal.

### Arithmetic contract

Ordinary integer arithmetic stays in its chosen width. This favors direct arithmetic; it is **not** checked mathematical addition. When wrapping would invalidate a quantity, request a checked operation or guard it, as in G3.3.

| Source operation | Required answer |
| --- | --- |
| Same fixed-width integer types: `+`, `-`, `*` | Preserve the type. Keep the low bits of the mathematical result, interpreted with the original signedness (two’s complement for signed values). This keeps the common operation closed and permits direct native arithmetic. |
| Integer `/` and `%` | Quotient truncates toward zero. Remainder has the dividend’s sign when nonzero. Zero divisor and signed minimum divided or remaindered by `-1` are arithmetic failures. |
| Binary floating point | Use IEEE binary16, binary32 or binary64 as selected. Round each operation to nearest, ties to even, with gradual underflow. Do not flush subnormal values to zero, fuse operations or reassociate when that could change a result. |
| Mixed native numeric types | A matching contextual literal can fit the other operand. Otherwise require a conversion to one common type; no implicit integer-to-float round trip. |
| Explicit integer conversion | Accept an in-range integer. For a finite real truncate toward zero, then require the result to fit. Non-finite inputs and truncated results outside the range fail. A request for deliberate low-bit truncation is a different library operation. |
| Explicit binary float conversion | Round once to the destination format. The programmer has selected that possible loss of precision. |

In binary floating point, a nonzero finite number divided by signed zero gives the corresponding signed infinity. Zero divided by zero is NaN (not a number), not an integer-style failure. NaN compares unequal even to itself; ordered comparisons involving it are false. Positive and negative zero compare equal but keep their signs. Ordinary arithmetic promises no specific NaN payload. A bit-preserving library operation must honor its own contract.

`int32(int8(100) + int8(100))` gives `-56`. Widening **before** adding gives `200`. The result is the same during compile-time evaluation. Failing operations use G0.5; an uncaught failure during required evaluation is a diagnostic. Named checked and saturating operations can deliberately request other behavior.

### Operations at the edges of an integer type

These are built-in rules for fixed and native widths. Use the selected platform width for `nativeInt` and `nativeUint`. A signed literal such as `-128` is checked as one literal; a unary operation on an already typed value is different.

| Operation | Answer |
| --- | --- |
| Unary `+` and `-` | Preserve the integer domain. Negation keeps the low bits, just like subtracting from zero. For binary floats, unary plus preserves the value and minus reverses the sign, including zero. |
| Bitwise complement, AND, OR, XOR | Use exactly the operand width. Binary operands use the same integer domain after literal fitting. No implicit 32-bit conversion. |
| `left << count` | Shift the selected width, discard high bits, fill with zeros. |
| `left >> count` and `left >>> count` | The first fills from the sign bit for signed integers, with zeros otherwise. The second always fills with zeros. Both preserve the left operand’s domain. |
| `++`, `--` and built-in compound assignment | Select the writable destination once. Read once, apply the corresponding arithmetic, then write once. Increment and decrement use a one in the operand’s domain. Prefix yields the installed value; postfix yields the old value. |

A shift count is an integer distance, not a second data operand. Check a bare count literal as `uint32`; accept a typed signed or unsigned integer without narrowing. At evaluation a negative count or a count at least the width fails under G0.5. Never mask the count. Failure before the write leaves the destination unwritten; side effects already performed are not undone.

```ts
const minimum: int8 = -128;
const negated = -minimum;                // int8: -128
const signed = minimum >> 1;             // int8: -64
const logical = minimum >>> 1;           // int8: 64
let last: uint8 = 255;
const old = last++;                      // old = 255, last = 0
const within = comptime(int8(-128) << 7); // int8: 0
const invalid = comptime(int8(-128) << 8); // Reject: count equals width.
const liveInput = comptime(minimum);     // Reject: ordinary broad binding.
```

These operations do not grant assignment to user-defined operators. An explicitly selected platform or library operation retains its own declared arithmetic.

### Which built-ins apply?

Apply the following rules after domain selection, both live and during required evaluation. They concern **built-ins**; a separately declared operation must meet section 3. Do not derive another operation by coercing an operand, choosing a host representation or interpreting a struct as an object.

| Operands | Arithmetic and comparison |
| --- | --- |
| Same fixed or native integer domain | The arithmetic, bit operations and shifts above; equality and mathematical ordering in the selected signedness. |
| Same binary floating domain | Unary signs; binary `+`, `-`, `*`, `/`, `%`; equality and ordering with the NaN and zero rules above. No implicit integer bit operations. |
| Two arbitrary-precision integers | Exact addition, subtraction, multiplication, negation, integer division and remainder with the zero-divisor rule; equality and mathematical ordering. No implicit fixed width. |
| Decimal | Only operations the selected contract defines; neither binary rounding nor the compiler host's decimal rules fill a missing answer. |
| Boolean, symbol, text, code unit | Same-domain equality by truth value, symbol identity, exact text or code-unit value respectively. Text plus text concatenates. No implicit numeric addition, normalization or conversion of an object to text. |
| Ordinary objects or callable values with identity | Equality of identity, not of fields or signatures. A copied reference still refers to the same object. |
| Stored value aggregates, including structs and fixed arrays | No built-in equality or ordering. Compare the relevant fields or use an explicit function. No synthesized traversal, memory comparison or manufactured identity. |

For finite floating operands and a nonzero divisor, `%` is the remainder after truncating the **exact** quotient toward zero, rounded once in the selected domain. A zero remainder keeps the dividend's sign. A NaN input, infinite dividend or zero divisor gives NaN. A finite dividend with an infinite divisor returns the dividend. Thus `comptime(7 % 4)` gives binary64 `3`, not `-1`; `comptime(-8 % 4)` gives negative zero. Integer remainder retains its different zero-divisor and minimum rules.

Equality (`===` or `==`) is noncoercing; the corresponding inequality negates it. Testing for absence follows section 4 even for an optional aggregate. Otherwise require a valid common comparison on present operands; narrow a union first if it has none. Ordering means `<`, `<=`, `>` and `>=`. Do not compare slot addresses or owners to bypass value or access restrictions. The built-in update forms require the corresponding operation and a valid write back. Unsupported arithmetic and comparisons are source errors, not invitations to use a JS conversion. For example, `defaultvalue<Point>() === defaultvalue<Point>()` is invalid even though each construction is valid.

In particular a floating singleton admitting only positive zero cannot be substituted for an observation that may still be negative zero. Comparing two known zero values yields true, not an instruction to change either operand. At a successful equality branch preserve **all** remaining alternatives which compare equal, and at a negative branch exclude only cases ruled out by that comparison. NaN need not equal itself. A test such as `value === value` therefore cannot be folded to true for all floats.

**Decimal is a library or platform domain.** Its selected contract must specify precision, scale range, rounding and overflow. Preserve the written digits and requested domain. A declaration called `decimal` alone cannot provide those facts. A missing required format blocks checking. An operation outside a specified contract is an error. Neither permits substituting binary floating point.

## 2. Value aggregates

```ts
type Point = Struct<{ x: int32; y: int32 }>;

const original: Point = { x: 1, y: 2 };
const changed = original;
changed.x = 10;
```

**Rule:** `original.x` remains `1`. An ordinary object assignment would alias the object. A value aggregate is copyable only if its components permit copying. A value containing an owned resource cannot duplicate that resource by assignment.

### What does assignment do?

| Kind | Meaning of `const second = first` | What a target may change |
| --- | --- | --- |
| Copyable value, including a struct or a fixed array of copyable elements | The two containers are independent. Each component follows its own assignment rule. | Omit physical copies only when nobody can distinguish the result. |
| Ordinary object with identity | Both bindings refer to the same object. Mutation through one is visible through the other. | Storage location, provided identity and aliasing survive. |
| Owner or value containing an owner | An ordinary copy is invalid. Use `move(first)` to transfer responsibility. | Transfer representation, never the number of live owners. |
| Borrow or location | Preserve the same origin, permissions and duration. Do not turn an exclusive access into two independent accesses. | Calling convention, not the accessible location. |

Changing a copied point’s coordinate does not change the original. If a field instead refers to an ordinary object, copying the containing value copies that reference, not the object. `const` prevents rebinding; it is not a deep freeze. A mutable field, a read-only view and exclusive access are three different contracts.

### Matching fields do not change the kind of value

```ts
function change(point: { x: int32; y: int32 }): void {
    point.x = 10;
}

const point: Point = { x: 1, y: 2 };
change(point);                            // Reject: value, not an object.
const separate = { x: point.x, y: point.y };
change(separate);                         // Changes only separate.
```

A directly contextualized literal can construct a `Point`. An already formed `Point` cannot become an identity-bearing object by structural matching. Passing it to a `Point` parameter copies it; passing a writable reference to its storage permits changing the original. No implicit boxing, temporary write-back or invented identity.

Structural matching is useful **within** a category. It cannot erase storage, access, ownership or lifetime restrictions, even through generics, unions, destructuring or casts. Reading a narrower set of fields must not change how a value is copied or released. Forgetting a field never authorizes deleting it.

**Stored shape.** A value aggregate needs a complete finite list of stored fields. Distinguish an empty list from an unknown one. A computed name must identify one key without live execution. Reject duplicate effective keys and a shape that substitutes an accessor, index signature or method for required storage. Resolve spreads to their real source fields; do not manufacture field order from a union. An inferred or mapped shape without a unique declared order cannot supply an ordered field inventory. Check each initializer against its destination while retaining its written evaluation position. Construction order and the declaration order of a completed value can differ (G4.1).

### Order is observable when an aggregate owns its fields

```ts
type LeftFirst = Struct<{ left: Owned<File>; right: Owned<File> }>;
type RightFirst = Struct<{ right: Owned<File>; left: Owned<File> }>;
declare const pair: LeftFirst;
const reversed: RightFirst = move(pair);
```

Reject the last line. After a transfer the very same files would close in a different order. For value aggregates with cleanup, require correspondence of the complete stored components, their release contracts and their **ordered sequence of obligations**, recursively. Do not drop, duplicate or reorder a release by projection, assignment, forwarding, union reduction or substitution. Treat an open component as potentially requiring cleanup until its actual substitution proves otherwise. Matching names and types alone do not establish this. A simple alias preserves the order.

This is not nominal typing. Separate declarations with the same field correspondence and obligation order can agree. A release-free copy into another compatible value shape uses the destination's field inventory; match by field, not ordinal. A writable alias cannot change the stored shape or order. G2's ordered inspection always uses the selected declaration. Explicit construction of a **new** aggregate with legal component transfers selects its own order; written initializer order still decides evaluation and partial cleanup.

### One rule for all writable paths

A writable view of an existing slot must preserve its **complete checked storage type**. This is called invariance. Apply it to object members, array elements, mutable views, callbacks, generic forwarding and G4’s writable references. Preserve the available operations too: a setter does not supply storage, a method is not a replaceable field and a read-only view cannot restore write access.

```ts
const narrow: { index: Fin<4> } = { index: 3 };
const reader: { readonly index: uint32 } = narrow;   // Valid.
const writer: { index: uint32 } = narrow;            // Reject.
```

`Fin<4>` means a `uint32` below four (G3.4). Reading it as a `uint32` is safe. A writer could install 100 and invalidate the original object. Reject the alias **when it is formed**, not after a bad write. A new, independent `uint32` slot initialized from the read is fine. This rule protects shared storage; it is not a ban on copying a value to a new destination.

```ts
type FileBox = Struct<{ file: Owned<File> }>;
const box: FileBox = { file: openFile() };
const alias = box;                        // Reject: would copy an owner.
```

An unrestricted object cannot expose a directly movable owner field. Reject an unqualified object literal `{ file: openFile() }` in that context: two aliases could outlive a move through one of them. Use an owning value like `FileBox` and lend access explicitly. The same restriction applies to an escaping closure that captures a resource. Do not make it freely copyable or extend the resource’s lifetime implicitly.

### What a generic operation requires

```ts
function duplicate<T>(value: T): FixedArray<T, 2> {
    return [value, value];
}

function forward<T>(value: T): T {
    return move(value);
}

function make<T>(): T {
    return defaultvalue<T>();
}
```

| Operation on a generic input | Requirement in the checked contract |
| --- | --- |
| Return or store a named value by ordinary value read | It must be copyable. For an object, copying means copying its reference. For a shared borrow the same origin and restrictions survive. |
| `move(value)` | The binding must be initialized, transferable and free of conflicting access. The source becomes unusable even when a physical copy would have been cheap. |
| `defaultvalue<T>()` | The selected type must have a valid default. |
| `left + right` | A unique applicable operation must exist with the required operand and result types. |

Infer the requirements from the operations on each selected path (G0.5). The earlier `identity` and `duplicate` require copying. Neither accepts `move(file)`: the caller’s transfer does not make the callee’s ordinary reads legal. `forward(move(file))` works because the body also transfers. A fresh result, such as `openFile()`, has no previous binding to consume. This is not an implicit last-use move.

A capability is a property of the selected type and shape, not a guess based on the current contents. An optional owner is not freely copyable just because one execution might hold absence. A zero-length fixed array has no component to copy or initialize, regardless of element type (G3.1).

### A default must be valid for the type

```ts
const origin = defaultvalue<Point>();
const count = defaultvalue<int32>();
```

The requested values are `{ x: 0, y: 0 }` and `0`. A type-only request needs a language rule: an ordinary function cannot return `0` for every `T`. Admit zero for ordinary numeric domains, `false`, the zero code unit, and value aggregates whose fields all have defaults and which require no other initialization. A narrower type must independently admit the proposed default: `Fin<4>` admits zero, `Fin<0>` does not. A generic default request carries that condition to the actual substitution. A fixed array defaults each element under this rule; an empty array has no elements to initialize. For an optional value the default is absence, not the payload’s default. Never infer a default from an all-zero memory image.

`make<Point>()` works. Reject `make<Owned<File>>()` and `defaultvalue<NonZero<int32>>()`. Inference makes `make` conditional on a default; it cannot implement a promise to construct every `T`. This is not implicit initialization of locals. An ordinary factory such as `() => openFile(path)` works when the caller chooses how to construct a value. It cannot answer the different question “what, if anything, does this type guarantee without a supplied factory?”

## 3. Operators selected by operand types

```ts
import { operator } from "@tsonic/core";

class Vector2 {
    constructor(readonly x: float32, readonly y: float32) {}

    [operator.add](other: Vector2): Vector2 {
        return new Vector2(this.x + other.x, this.y + other.y);
    }
}

const result = new Vector2(1, 2) + new Vector2(3, 4);
```

The result has coordinates `4` and `6`. This example declares a class, so the new result has object identity. Arithmetic syntax alone does not turn a class into a copyable struct or authorize duplicating a mutable input. A method merely named `add` is not an operator declaration. Evaluate each operand exactly once, left to right. Do not silently swap them. A missing or ambiguous operation is an error.

The initial overloadable family is binary arithmetic: `+`, `-`, `*`, `/` and `%` select `operator.add`, `operator.subtract`, `operator.multiply`, `operator.divide` and `operator.remainder` respectively. Resolve one left-hand instance operation with one right operand, possibly generic. Check its declared result; do not require it to be either input type. Existing built-ins keep their specified meaning. This does not open equality, ordering, shifts, indexing, assignment or conversion to user-defined resolution.

The selected operation includes its receiver and argument access modes, return type and effects. A target can use an operator, a method, a free function or equivalent instructions. It must not repeat an operand, change the selected declaration or reassociate observable calls. The result may differ from both inputs, as in G3’s matrix multiplication. A user-defined `a * b` does not provide `a *= b`. Write the assignment explicitly if the result fits and the destination can be written.

### Generic code needs the operation and its result

```ts
import { operator } from "@tsonic/core";

interface ClosedAddition<T> {
    [operator.add](right: T): T;
}

function sum<T extends ClosedAddition<T>>(left: T, right: T): T {
    return left + right;
}
```

Use the same selected signature to check the generic body and its substitutions. A built-in addition qualifies only if it returns `T`. A library operation that returns a different type cannot satisfy this constraint. For `sum(vectorA, vectorB)` the operands can be runtime data even though their types select the addition while compiling. An ordinary method signature would allow a method call, not `+`. A blanket `Numeric` constraint would not specify the result or admit vectors.

### An operator is not a replaceable property

```ts
function getAddition<T extends ClosedAddition<T>>(value: T) {
    return value[operator.add];            // Reject: no property to extract.
}
```

The bracketed declaration uses a recognized operation selector. In an interface it states a requirement; in a class it can supply an implementation. In neither case does it create a property for `keyof`, indexing, assignment, field enumeration or an ordinary method quotation. A number can satisfy `ClosedAddition` without acquiring a method. To pass addition as a function, write a function that performs `left + right`. No runtime operator dictionary, prototype patch or boxing is implied.

## 4. Absence and alternatives

A present `0`, `false` or empty string is not absence. Source `null` and `undefined` share **one native absence state**. Construction, narrowing, equality with an absence literal, optional chaining, defaults and `??` must agree. A source test for either absence literal tests that same state; do not manufacture a second tag. Testing `value === null` and then `value === undefined` cannot distinguish two native cases. Keep original source types for diagnostics. A missing dictionary entry may still be distinct from a present entry whose value is absent.

```ts
const reading = nextReading() ?? readBackup();
```

Evaluate `nextReading()` once. For `0` keep zero and skip the backup. For absence evaluate the backup once. The representation may vary, not that choice. For other unions keep every distinction observable through supported narrowing and dispatch, even when two alternatives have the same physical width.

### Observing a domain

Expression `typeof value` evaluates its operand once and returns **a category string**, not a type identity. The type query in `type Result = typeof value` instead reads the checked type without executing the operand. Never use the expression's broader category to choose a narrower overload.

| Value observed | Result of expression `typeof` |
| --- | --- |
| The one absence state, written `null` or `undefined` | `"undefined"` |
| Fixed and native integers, bounded indices, binary floats, selected decimal | `"number"` |
| Arbitrary-precision `bigint` | `"bigint"` |
| Text and a single `char` | `"string"` |
| Boolean; symbol | `"boolean"`; `"symbol"` respectively |
| Callable value, including a class constructor | `"function"` |
| Other present objects and aggregate values, including arrays | `"object"` |

A literal or refinement has its underlying category. Apply the test to the observed payload, not a wrapper for access or ownership. Observation cannot move a value, read an uninitialized output or bypass a conflicting loan. A value used only as a type has no live category. A foreign value needs a specified source category. Do not infer one from its physical representation.

```ts
function inspect(value: int32 | float64 | string) {
    if (typeof value === "number") {
        return value;
    }
    return int32(0);
}
```

The true path keeps **both** numeric alternatives. The false path keeps text. Intersect the actual alternatives with the matching categories, or remove those categories for a negative test. Do not conclude that an otherwise unknown number is binary64, that every string is a `char` or that an observed function has a usable signature. A category alone licenses only operations justified for all remaining alternatives. Testing for one width requires separate, valid source evidence.

The same observation applies in `comptime`. In supported type operations `null` and `undefined` denote the same absence: neither a conditional type nor a template literal type can separate them. Both produce the text `"undefined"` in template substitution. Keep the original spelling for source diagnostics. Missing arguments, absent properties and missing keys remain questions about presence, not a second absent payload. A flag, emitted language or library implementation cannot redefine these observations.

## 5. What stays out

| Candidate | Why it is not another language feature |
| --- | --- |
| A second calling convention for compile-time parameters | Generic arguments already identify the specialization. An ordinary `scale(signal, gain)` must accept a live gain, even if one caller happens to pass `2`. |
| Distinct byte and Boolean families | `uint8` and `boolean` already have the required domains. Another spelling alone is not another type identity. |
| Separate syntax for saturating, wrapping or checked arithmetic | An explicit operation such as `saturatingadd(a, b)` can name a particular policy. Ordinary `+` still needs one defined rule. |
| Matrix syntax, arbitrary operator tokens, implicit operand reversal, overloaded assignment or short-circuiting | Existing arithmetic tokens cover the motivating case. These additions would change parsing, evaluation or mutation without a demonstrated need. |
| Custom indexing protocol for every collection | An ordinary `matrix.at(row, column)` suffices for a computed result. A real element location or a fixed extent has the stronger rules in G3 and G4. |
| New union, enum or optional-value syntax | Existing source forms already express alternatives and narrowing. A target representation is not a new source alternative. Native absence is one state, not a request for extra tags. |

**Next:** [G2 · Compile-time programming](G2-compile-time-programming.md)
