# Fixed 128-bit integers and packed storage

[Values](../../VALUES.md) owns arithmetic. [Records](../20-records-and-patterns.md)
owns field identity. [Attributes](../target-access/27-attributes.md) owns
marker binding. This part specifies how the shared compiler carries the
two integer domains and the storage promises to each writer.

## 1. Integer domains

Declare `int128` and `uint128` in `lang:numbers`. Apply the same import,
shadowing, identity, generic and overload rules as for `int64` and
`uint64`. Each occupies 16 bytes in scalar storage. Both are Plain,
implicitly copyable, sendable and shareable. Neither is an address.
Use the closed domain for comparison, map and set keys, equality,
generic arguments, static arguments, unions, switches and text.

| Domain | Minimum | Maximum |
| --- | ---: | ---: |
| int128 | −170141183460469231731687303715884105728 | 170141183460469231731687303715884105727 |
| uint128 | 0 | 340282366920938463463374607431768211455 |

The declaration catalog supplies NumericDomain.Int128 and UInt128.
NumberSet uses the catalog index once per domain. Keep the existing
relative order within the signed, unsigned and floating families. Include
each new width in its own family. Iterate by the published domain count.
Do not infer signedness or floating membership from a numeric interval
of tags. The domain table owns width, signedness and inclusion.

### Literals, inference and static values

Parse decimal, binary, octal and hexadecimal integers into the existing
exact magnitude. Validate separator placement and charge the ordinary
literal budget. Include a direct sign and parentheses before the fit
test. Refuse an out-of-domain value even in wrapping code. Preserve
int32 and float64 defaults. A larger value supplies no implicit request
for a wider type. Keep the established distinction between a token
going directly to a conversion and an already typed operand.

In an open numeric bound check the token against every candidate.
Retain the exact bits per member, including candidates with identical
low words. Select only after substitution. Use all bits and the domain
for interning, comparing and hashing constants and instance arguments.
Format static values and diagnostics as full decimal integers. An array
extent, position, exponent or shift count keeps its declared domain.
Validate it before any conversion to a local index.

```ts
const least: int128 = -170141183460469231731687303715884105728;
const most: uint128 = 0xffff_ffff_ffff_ffff_ffff_ffff_ffff_ffff;
const upper: uint128 = 1 << 127;
const beyond64: int128 = 18_446_744_073_709_551_616;
function bump<T extends int64 | int128>(n: T): T { return n + 1; }
```

Reject each of the following independently. The default cannot hold
the first token. The second exceeds the destination. The next two
violate signedness or the shift range. The last mixes established types.

```ts
const missing = 18446744073709551616;
const tooBig: uint128 = 340282366920938463463374607431768211456;
const below: uint128 = -1;
const count: uint128 = 1 << 128;
function mix(a: int128, b: uint128): int128 { return a + b; }
```

### Operations

Use the existing Arithmetic, Unary, Convert, Compare and Parse rows.
The same operation and policy determine required evaluation, optional
folding and execution. Preserve the fault site and cleanup edges.
A reached fault in a required constant is a compile error. Optional
folding keeps the failing operation and its execution point.

* Compute the mathematical integer before reducing modulo 2^128.
  For a signed result subtract 2^128 when bit 127 is set. For checked
  arithmetic reject a result outside the destination first. Preserve
  carry through the full product and check before dropping any word.
  Integer power takes a uint32 exponent. Use repeated squaring without
  unbounded intermediate growth. Stop before an unused final square.
* Divide toward zero. The remainder has the dividend's sign or is zero.
  Division and remainder by zero fault. Minimum divided by −1 wraps to
  minimum or faults under checked arithmetic. The remainder is zero in
  both policies. Avoid a host division that would trap on that pair.
* Complement and bitwise operations use exactly 128 bits. Right shift
  propagates the sign only for signed `>>`. Interpret `>>>` through the
  unsigned bits and restore the result domain, including count zero.
  Shifts take uint32 in 0 through 127. Reject an invalid constant count
  and fault on a dynamic one before performing the shift. Checked left
  shift tests the unbounded product. No host masking of counts.
* For integer conversion first interpret the source at its own width.
  Apply the destination range check or its modular reduction. Sign
  extension of a negative value and zero extension of an unsigned
  value therefore work through the same operation.
* Round an integer once to the destination floating format from its
  exact magnitude, with ties to even. Keep all discarded bits in the
  sticky test. An established integer may round to infinity. A literal
  required to fit a finite floating domain must remain finite. Convert
  a finite float to integer by truncating toward zero and comparing
  the exact truncated value to both bounds. Nonfinite and out-of-range
  results fault in either mode. Never compare to a rounded maximum.
* Use the existing complete decimal parse grammar and null on failure.
  Fit the signed magnitude before storing. Interpolation and the decimal
  spelling of a constant include all digits, with one minus for negative
  values. Treat zero as `0`. Do not negate the signed minimum at width 128.

## 2. Publication and ABI

Use one fixed scalar representation in the checked program. Bits has
four uint32 words. Number the words in publication order. Bit 0 is
the least significant bit of the value.

| Position | Field | Bits |
| --- | --- | --- |
| First | `word0` | 127–96 |
| Second | `word1` | 95–64 |
| Third | `word2` | 63–32 |
| Fourth | `word3` | 31–0 |

For the value one, publish `(0, 0, 0, 1)`. For 2^96 publish
`(1, 0, 0, 0)`. Zero all unused high bits even for a negative narrow
integer. Interpret a sign only at the known domain width. Floating
formats and characters occupy their existing low positions. The Boolean
patterns are zero and one. Comparisons of stored patterns include all
four words. No new operation or parallel constant table is needed.

The platform bit carrier, literal encoding, Wide conversions, float
codec and scalar constructor must agree. Wide owns exact arithmetic.
Extract words after reducing to the requested width. Reassemble the
unsigned value by shifting and adding the four words before interpreting
the sign. A float codec reads and writes only its format width. The
compiler itself needs only uint32 words and its existing Wide operations
to represent the new constants during bootstrap.

Keep the declared domain, operation policy and result type on every
edge. A writer consumes these facts for each closed instantiation.
For Unknown extraction use the same exact-fit test as every other numeric domain.
Publish all bits through constants, aggregate components, attributes,
fixed external values, debug displays and selected signatures. Validate
the domain, word count and zero extension at the checked boundary.
Reject a producer and consumer that disagree about this shape.

| Boundary | Required representation |
| --- | --- |
| JavaScript | A bigint for either integer. Construct from exact bits or exact integer text. Normalize to 128 bits at the specified cuts. Emit bigint in declarations and check type and range on ingress. Never silently accept a Number as a 128-bit argument. |
| C# | System.Int128 or System.UInt128 with explicit policy, signed interpretation and checked fault translation. |
| Rust | i128 or u128. Preserve the specified wrapping and checked cases independently of build settings. |
| Mojo | Signed or unsigned scalar with the full width. A pair of words is internal to the writer if required. No tuple type crosses a public declaration. |
| Typed value bridge | Exactly sixteen bytes, little-endian, two's complement for signed values. Preserve the domain in the checked signature. Reject a short value or extra payload. |

A foreign signature requires evidence of width, signedness, alignment,
argument and result classification and calling convention for the
chosen target and ABI. The bridge byte order gives no evidence for a
native call. Passing two registers as two parameters is a different
signature. Refuse an unsupported reached boundary at its declaration
or use. Keep a supported internal use available. In particular, a
JavaScript host overload cannot distinguish two integer widths solely
by the shared bigint representation.

Use the ordinary element and transfer proofs for arrays and storage.
Every container must preserve all 128 bits including updates and copies.
A scalar domain alone grants no atomic operation, SIMD instruction,
device layout, foreign alias, pointer width or serialization convention.
Use each feature's own admission rule. Diagnose an unsupported reached
operation before emission.

## 3. Packed storage

`attr(packed(n));` from `lang:attributes` caps field alignment on a
value class with a known Plain layout. Refuse a record or alias at the
directive and suggest declaring a value class. Two names for one structural
record denote the same type and cannot select different storage layouts.
Resolve by declaration identity, also through a renamed import. Use the
existing subject, duplicate and argument checks. Require one constant
positive power of two in bytes fitting uint32, as for `align(n)`.
Packing applies to the aggregate. It does not select a calling convention.
Keep the checked
Plain, copy, move and thread obligations. A generic declaration must
prove the storage requirements from its bounds and each selected closed
application supplies the concrete field sizes.

```ts
import { attr, packed, align } from "lang:attributes";

attr(packed(1));
class Header implements Plain {
    tag: uint8;
    length: uint32;
    constructor(tag: uint8, length: uint32) { this.tag = tag; this.length = length; }
}

function lengthOf(h: Header): uint32 { return h.length; }
function setLength(h: mut<Header>, n: uint32): void { h.length = n; }

attr(packed(1), align(4));
class Aligned implements Plain {
    length: uint32;
    tag: uint8;
    constructor(length: uint32, tag: uint8) { this.length = length; this.tag = tag; }
}

function first(h: Aligned): borrow<uint32, h> { return h.length; }
```

Assume a uint32 loan needs four-byte alignment. The first layout has tag at 0, length at 1, size and stride 5,
alignment 1. The second has length at 0 and tag at 4. Explicit outer
alignment adds three trailing bytes, giving size and stride 8. It never
changes field offsets. With the fields of Header, `packed(2)` places
length at 2 and gives alignment 2 and stride 6. With `packed(4)`
length starts at 4, alignment is 4 and stride is 8. These examples
assume uint8 has alignment 1 and uint32 has natural alignment 4.

### Storage plan

| File | Owns | Excludes |
| --- | --- | --- |
| core/storage/packed | Sizes, offsets and alignment of one closed value class in unsigned bytes | Which class asks for it |
| program/rows/packed | The packed layouts of a program and the places whose address is needed | Computing a layout |
| program/assembly/packed-layouts | Check every packed declaration, also an unused one, and calculate the closed layouts | Addresses and loans |
| program/assembly/packed-addresses | Where a packed field becomes a loan, and the refusal of a misaligned one | A copy, move or write of the field |

Each closed nominal type has one layout. Query `program.packed(type)`
by `TypeId`. A type alias, import, substitution, field, array element,
parameter or result uses that type's plan. No extra origin travels with
a value. Copy and move preserve the layout. The class declaration
supplies the physical sequence of stored fields in written order.
Keep evaluation, destructuring and cleanup order independent of byte
offsets. Records keep their ordinary structural identity and field order.

For the common 64-bit address space the greatest representable byte
count is 18,446,744,073,709,551,615. Each numeric scalar has natural
alignment equal to its exact width in bytes, including 16 for either
128-bit integer. A target with a different ABI must supply its scalar
alignments and address limit to the common planner or refuse the
reached physical storage use. A target must still prove compatibility
with each foreign and device declaration.

Begin at offset zero. For each field take the lesser of its ordinary
storage alignment and n. Round the offset up to that alignment, place
the field and advance by its complete storage size. With n equal to one
there is no inter-field padding. Use a scalar's exact byte width. A
nested aggregate keeps its own interior and tail padding. A fixed array
uses its element stride. The aggregate alignment is the greatest of one,
the capped field alignments and the explicit outer alignment, if any.
Round the final offset up to this alignment for size and stride. Apply
the target's empty-storage rules to zero-size constituents. Check each
sum, product and final round-up against the target's address limits.
Reject an impossible layout with the field path and requesting site.

Source packing fixes relative order and caps placement alignment.
It gives no common byte order, bit-field mapping or initialized padding.
Do not use padding for equality, serialization, release flags or hidden
state. Native and device boundaries still require an exact compatible
representation, including the enclosing stride and the alignment of
each placement. Reject an incompatible signature without changing it.

### Access and loans

Load a field by value from its exact extent. Store a value at that same
extent, evaluating the receiver, projections and value once in ordinary
order. Preserve move and copy rights. A writer can use a supported
unaligned value operation or transfer the bytes through aligned local
storage. A temporary may serve a value read. It cannot stand for an
address, a returned loan or a change to the original field. Do not
form an unaligned host reference, even for one expression.

Track guaranteed base alignment and the complete projection offset.
For a power-of-two requirement A the base guarantee and the offset
must both be multiples of A. Include every varying index stride in
that test. An exact index contributes its actual displacement instead.
Keep the full offset through nested projections. A nested aggregate
may begin unaligned while one of its fields lands at an aligned offset.
An unaligned field can still be read or assigned by value.

Require a proof at each address-forming use, including implicit loans,
method receivers, slices, retained captures, returns, generic calls,
pointer access, atomic and volatile requests. Follow each possible
base address through choices and aliases. A loan of the enclosing value
preserves its guaranteed base alignment into callees. For an open call record the
alignment obligation on the projection and discharge it against each
actual placement, including exported entry assumptions. A by-value
scalar input can take the loaded value. Never repair an escaping loan
by copying into a temporary.

Reject these examples separately. The first would expose a misaligned
field. The second requests packing for a value with managed storage.
The third marker requests a non-power-of-two alignment. The last one
selects a record and must suggest a value class.

```ts
function bad(h: Header): borrow<uint32, h> { return h.length; }
attr(packed(1));
class TextRow { text: string; constructor(text: string) { this.text = text; } }
attr(packed(3));
class Wrong implements Plain { tag: uint8; constructor(tag: uint8) { this.tag = tag; } }
attr(packed(1));
type RecordHeader = { tag: uint8, length: uint32 };
```

### Writer facts and ownership

The shared marker reader resolves the subject, validates fields and
publishes the checked byte cap and its site. The shared layout owner
publishes one plan per closed value class through `program.packed(type)`.
An unpacked type returns null.

| Fact | Meaning |
| --- | --- |
| Closed type | Use the nominal TypeId as the single layout key. |
| Field sequence | Logical field position and type in physical order, including each nested plan. |
| Packing and alignment | Field cap n and any explicit outer alignment on this subject. |
| Access | Value load, value store or address demand at a checked projection with its site and required alignment. |

One shared layout calculation accepts the target's scalar sizes,
alignments, strides and limits. It returns the concrete size, alignment,
stride and offset for each field, and the guaranteed alignment at each
projection. The shared loan check rejects every demand known to fail.
An obligation depending on target layout must succeed before the
writer can emit a use. A missing proof is a refusal. Keep marker errors
at the directive, access errors at the demand with a related field
site, and ABI errors at the selected boundary.

Each writer consumes these results. A target with ordinary objects may
erase byte layout for a value whose physical storage is unobservable.
Keep the same checked loan restrictions. For any observable storage
use, including a typed buffer, implement the exact plan or refuse the
reached use. No target re-sorts fields, makes a loan permissive or
recognizes packing by the text of the marker.

## 4. Required examples for verification

* Exercise minima, maxima and adjacent invalid magnitudes in each
  radix. Include direct signs, contextual operands, both default
  widths, an open bound and different instances with equal low 64 bits.
* Compare required constants and runtime results around bits 31, 32,
  63, 64, 95, 96 and 127. Include minimum divided by −1, both policies,
  remainder, divide by zero, shifts 0, 64, 127 and 128, and failed
  conversion with a visible cleanup. Include wrapped and checked power.
* Convert 2^64 + 2^11 + 1 to float64. Round upward from just beyond
  the midpoint. Convert 2^127 to int128 with a fault and to uint128
  exactly from float64. Check parse, templates, typed host calls,
  bridge round trips and all sixteen bytes with distinct high words.
* Compare Header with packing 1, 2 and 4, a class with reversed field order,
  an import alias, nested packed fields, fixed arrays and a closed
  generic. Check unaligned load and store without changing adjacent
  sentinels. Exercise an aligned loan, rejected hidden and explicit
  loans, an incompatible ABI, overflow of stride and an unused marker.
