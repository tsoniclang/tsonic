# 2. Values

Tsonic owns native memory for lists, text and objects.
Its comparison with managed storage is in [measurements](../measurements.md),
sections 3–10. It does not require a change to source-level ownership.

## 1. Layout and files

Index layouts by closed `TypeId`. Allocate an identity, classify inline and
indirect edges, finish dependencies, then compute physical size, field
offsets, alignment, stride, storage initialization, copy and end operations.
Use checked size arithmetic before allocating or addressing. Empty values
have distinct addressable storage where an address is needed. Native
allocations contain no untracked GC reference. Record layout by the order in
`recordLayout` and class layout by the order in `classLayout`. Expression
order is independent of field order.

Layout determines size, shape, boxing, unions and views. The modules in src/emit/types turn these decisions into declarations. Constants use emit/values/constant.

| Folder | Files |
| --- | --- |
| `src/runtime/storage/` | `Allocation.cs` owns aligned allocation, `Root.cs` retains managed objects, `Cell.cs` owns stable storage, `TextBlock.cs` retains immutable characters. |
| `src/runtime/collections/` | `List.cs`, `Slice.cs`, `Entries.cs` and `Map.cs` own storage and operations. A set uses the map entries with a byte value. |
| `src/runtime/text/` | `Text.cs` owns scalar access and construction, `Position.cs` checked offsets, `Encoding.cs` strict UTF-8 and UTF-16, `Search.cs` search and replacement, `Case.cs` default mappings, `Format.cs` interpolation and `Parse.cs` number grammar. |
| src/runtime/numbers/ | Number.cs implements edge cases and conversions, SmallFloat.cs handles half formats and NumberText.cs produces shortest round trips. |

Use the platform ABI's natural alignment for native fields, including
pointer fields, and explicit padding when a generated view spans fields.
Validate offsets and sizes against the SDK on both target architectures.
An inline cycle must already be excluded by the shared compiler. Keep list,
reference, callable and other indirect edges indirect. For an exceptionally
large inline component use dedicated owner storage before enclosing layouts
overflow the CLR's limit. A representation threshold belongs to the closed
type, never the call site. The inclusive limit for in-place **fixed
arrays** is 4096 bytes of elements. A large inline aggregate can be referred
to by address even when one field has a different storage policy.
For records and value classes, budget 256 field and union-arm occurrences
per closed shape, counting a repeated field independently. Stop at borrowed
and reference edges. Exceeding the budget gives the product one native
allocation with typed ref access at eight-byte rounded offsets from
`sizeof`. This budget controls placement, not source acceptance. Unions
store a separately backed arm by its handle. Construction reserves cleared
storage, copying allocates independent backing, a move clears the old
handle, and physical release frees after the children. A field-only marker selects a typed storage cell at the same offset,
as specified in part 10. Explicit alignment above eight bytes also
selects native backing and its matching aligned release. Measure the budget with the large cases.
CSHARP_LAYOUT is reserved. Emitting it requires a demonstrated limit after legal placement choices.

Classify an aggregate by following its owned inline fields and union
arms. Visit each type once in that walk. A pointer-bearing representation
ends the walk along its edge. A borrowed field contributes no claim.
Whether a representation needs physical release and whether it has a
copy method are separate facts. Emit a physical end for nested storage
even on a move-only type. Generate a copy method only when its owned
parts support the operation. The shared checker decides when to copy.
Use the policy of the complete element for collections of aggregates,
including nested lists and tables. Retain the separate policy of each
inner container. An erased element on a recursive edge schedules the
binding's pending action.

## 2. Owners and managed roots

A taken aggregate constant constructs fresh objects for each component.
Fixed arrays and lists use the same recursive initializer for each child,
including cells with a release policy. Start empty arrays without a seed.
The zero tag denotes null. For a nested zero array, fill with independent
copies of its seed and end the seed once. A sparse replacement ends the
displaced value and installs the new claim without copying it.

For list construction and growth, fill only the added range. The exact
`PlainItems<T>` policy permits Span.Fill in windows of at most Int32.MaxValue
elements. Other policies copy each seed in order, even if release is empty.
Shrinking uses the existing reverse release order.
A lent constant can supply a result that outlives the call. Collect its id
from the lowered references after method emission, deduplicate with module
constants and give it one permanent native cell. Handle a closed union by
the actual arm, including filled array arms. A mutable reference-class object
or an object with a hook is excluded from evaluator constants by shared
part 7. Do not apply that exclusion to ordinary value-class fields.

* Keep small ordinary records, classes and fields in place. A reference
  class has a unique stable native allocation. Moving it preserves its identity.
  Use a pointer-sized `Owner` with typed `Create<T>` and `Data<T>` access.
  Derive T from the verified class at each use. Making the handle itself
  generic introduced a circular load dependency in a .NET 11 probe with
  an explicit-layout nullable payload containing its enclosing class.
  For a recursive collection field use a nonrecursive scalar instantiation
  of its header as storage and lend the closed type over it. This keeps
  the same pointer and length fields without a loader cycle.
  A recursive shared or mutex handle in a field or variant can have
  the same loader cycle. Its single native pointer occupies a `nuint`
  with a typed ref accessor at that offset. Verify the size equality in
  representation tests. On the final strong release hold the implicit
  weak claim while the pending stack visits the payload. Dispose the lock
  after the payload and relinquish the implicit claim last.
  A larger owner has a block with one responsible slot. Copy only if the
  checked operation says so. A large copyable value needs its own backing on
  copy when its fields can change independently. Explicit copies recursively
  follow field and handle policies. No implicit copy of lists, fixed arrays,
  tasks, sequences, functions or reference-class owners.
* Use `NativeMemory` with matching aligned or ordinary allocation and free.
  A zero count never requires dereferencing a null base. A failed allocation
  or an impossible dynamic allocation size is terminal under the shared
  resource rule. No half-grown list or catchable memory fault. Deallocate
  on the thread of the final owner, including a different thread after transfer.
* A managed reference stored in native memory is a token for a strong CLR
  root. Use an allocated `GCHandle` and a native reference count for shared
  token lifetime. A token points to the managed object through the handle,
  never through its address. Comparing two identity handles compares the
  CLR objects by reference, even when they have different tokens. A foreign
  struct with managed fields lives in a managed typed cell. Copy the struct
  into a new cell for an independent value copy, preserving the references
  it contains. Managed method locals may use CLR references directly until
  a physical representation boundary. No pinned handle by default.
* Texts, positions, pattern data and other immutable copies can share a
  block. A physical retain duplicates the claim, a move transfers it, and
  a physical end relinquishes it. Use atomic count operations on blocks that
  can be held on multiple threads. Guard count overflow. Keep a single
  process-lifetime representation for immutable constants. Do not leak a
  reference count by treating each constant read as a new immortal allocation.
* The language has no release step for an implicitly copyable value.
  Physical storage can still require an end. [Part 3](03-loans-and-releases.md)
  distinguishes the two, including fields in partial objects, a text inside
  a union and a library handle in a generic value. A target storage end
  cannot fail, call a program hook, run a listener or decide a lifetime
  visible to the source. An object that requires any such action needs
  a semantic owner or a declared platform protocol.

Inline records of plain fields or retained text and positions use the same
slot transfer rules as their fields. Emit an element policy for retained
records. Copying a stored value retains each field, moving clears the old
slot and ending walks fields in reverse. A record with a user hook must
use its verified cleanup instead. A borrowed spread of plain elements and
a transferred range use `Span.CopyTo` in chunks no wider than `int.MaxValue`.
Retain borrowed elements with owners individually. Moving the sole source
into a fresh empty destination transfers its allocation. Destructuring
clears detached ranges before ending the source.

## 3. Numbers, scalars and constants

| Form | CLR storage |
| --- | --- |
| `int8`, `int16`, `int32`, `int64` | `sbyte`, `short`, `int`, `long` |
| `uint8`, `uint16`, `uint32`, `uint64`, `Index<N>` | `byte`, `ushort`, `uint`, `ulong`, checked unsigned index value |
| `float16`, `bfloat16`, `float32`, `float64` | `Half`, a 16-bit struct carrying bfloat16 bits, `float`, `double` |
| `boolean` | `bool` in CLR code, a canonical 0 or 1 in storage |
| `void`, `never` | No data. A path returning normally from a verified nonreturning operation violates its contract. |
| `Error` | The native text of the message. Use an exception only while propagating a failure. No program-defined fields. |
| `Unknown` | Opaque object root. The payload can be absent even when the box is present. |

Keep the exact integer or IEEE bits from closed constants, including negative
zero, subnormals and special values. No spelling round trip through a host
double. `AggregateConstant` constructs components in order. `FilledConstant`
zeroes storage and applies its sparse changes in increasing positions. A
`CallableConstant` uses the selected target, a pattern its text and flags.
Each reached module constant has one lazily initialized unmanaged cell.
Use the ordinary projection path from that stable address. Materializing a
nested fixed array creates separate inner blocks even for zero rows. Apply
sparse overrides after ending the replaced default row. A verified element
projection uses `Element` after the checked or proven `Bound`. Runtime
operations with their own bounds obligations use `At`.
Share equal constant data when identity and the checked access permit it.
Never write a decimal literal that the C# compiler would fold differently
or reject before a runtime branch can be taken.

Follow the [operator table](https://github.com/tsoniclang/tsonic/blob/main/spec/current/VALUES.md).
Use the selected domain and policy on every operation. The SDK build mode
must not alter it.

* Integers use explicit unchecked narrowing at the declared width after
  promoted operations. Checked operations guard each required overflow
  and map it to the shared fault. Include unary negation and unsigned
  subtraction. Powers use unsigned exponents and repeated squaring, returning
  one at exponent zero and omitting an unused final square. Test division by
  zero first. Minimum signed value over −1 gives the minimum under wrapping,
  faults under checked division and gives zero for either remainder.
* A shift count is `uint32`. Test below the actual width before a shift.
  Arithmetic right shift extends the sign of a signed input. Logical right
  shift uses its unsigned bit pattern at that width, then restores the
  original type. For checked left shift verify representability before
  truncation. Do not allow the CLR to mask an invalid count.
* Preserve each floating result at its requested precision. Use ordered
  comparisons, IEEE equality and truncated-quotient remainder. Keep the
  native result of floating power where the language leaves it open. Never
  fuse two separately rounded operations into one.
* Round conversions once from the original source, ties to even. For a
  small float where an SDK conversion would introduce another rounding,
  decompose sign, significand and exponent, normalize subnormals, then round
  from the discarded bits with the original remainder. Propagate exceptional
  classes. Use the same rule for parsing exact decimal digits and computing
  small results. Verify widened arithmetic against exact boundary cases,
  including division at a midpoint. Truncate floats toward zero for integer
  conversion. Test the truncated value against exact bounds and reject
  nonfinite inputs. Integer casts wrap or check as specified.
* A proof can remove a failure check only when the shared operation and
  its type warrant it. A proven nonthrowing operation still needs a native
  form that produces the right result. Integer minimum remainder is an
  example. A user operator is a call to the selected instance.

## 4. Aggregates, unions and values of interfaces

Give each closed record and class its declared fields, including private
ones. A constructor builds in its actual destination or independent storage
until the success edge. An identity-bearing object stays in one allocation.
A record literal can write fields in a different order from the canonical
layout. Keep that order of effects. A value record never acquires identity by
being stored indirectly.

Use one tag per closed alternative in a union. Reserve the zero-initialized
state for absence where present. A pure null has no payload. Never encode
absence by sacrificing a valid value, including zero, a present null in
`Unknown`, or an empty sequence. Closed alternatives that collapse to one
type use that type. For simple optional scalars a native presence bit and
value are enough. Emit an explicit offset of zero even for one scalar
payload. Keep a lone retained or erased handle sequential to avoid
introducing a loader cycle. For other alternatives place the tag before an aligned
payload sized to the largest arm, using a closed unmanaged struct. Only
the selected arm can be accessed, copied, moved or released. No overlap of
CLR reference fields. Use an address for a large result after the final
successful exit. When an owned union temporary immediately transfers
to the same typed result at a synchronous return, install its producer
directly in the result slot. Keep the exit jump and every cleanup. The
root owns that result until the last successful exit. A move clears the old storage ownership even when the
tag remains meaningful for an enclosing value.

Use the closed arm set for `Test`, including a generic pattern that now has
one or no matching arms. An owned `Widen` remaps a tag and transfers the
selected payload, including an interface delivery already chosen by the
compiler. `null` and `undefined` at the language boundary mean one absence.
[Part 3](03-loans-and-releases.md) owns lent unions. Interface and function
values have separate data and dispatch identity, described in
[part 4](04-functions.md). `Plain`, implicit copying, identity, sendability
and presence of a release are independent shared answers. Never infer one
from the physical absence of GC references.

## 5. Arrays, lists and slices

The initial specialization uses ListBlock<T, Policy>. PlainItems has
no release cost. TextItems retains a text on copy and ends it on release.
For a move-only class or record use one closed `M0.Rn` per payload
identity shared by list, map, mutex and shared storage. Its `End` runs the
same release plan as a local. Selection must refuse any operation requiring
an unavailable copy before printing. The runtime invariant check cannot
be a source-language failure. A removed element is transferred, and
replacement installs the new value before releasing the previous one.
Append transfers an owned block’s elements without retaining them. A
destructuring pattern empties a transferred position before ending the
source block. Select storage once per closed shape. Compute the stride of nested
elements first, including alignment and any live count. A dynamic or
over-limit child contributes its descriptor. Through 4096 bytes of
elements inclusive use Fixed<T,Vn<T>>. V0<T> is an empty marker.
When elements require cleanup, OwnedFixed holds that storage and the
live count. A default or moved owner has no live elements. End live
elements in reverse, collecting failures as for lists. A transferred
element leaves an empty position. Slices point into the original field.
Frame and captured slots are in stable storage. Slice<T> always holds
the view directly. No view owns or frees its backing block.

* `T[N]` has a closed unsigned count. Use an inline array of unmanaged fields
  for a positive small count, an empty marker for zero and a single native
  block for large counts. No inline element is required for `T[0]`. A
  nested array uses the actual element stride at each dimension. The first
  extent is outermost. A fixed array has one owner even when its bits could
  be copied. Zero construction follows `ArrayFill` and the zero rules of
  the closed element, including an absent tag.
* Counts of lists, maps and sets are `uint32`. Check proposed count and
  allocation size in wider arithmetic before growth. Never truncate a
  count. Exceeding the representable count exhausts storage and ends the program.
* `T[]` is one owner of a pointer, unsigned count and capacity. Grow in one
  allocation per reserve, computing byte size at native width. Move existing
  elements without copying ownership or running hooks. Reallocation
  invalidates old addresses. Initialize reserved slots before increasing
  the live count. Keep initial counted construction zeroed for cleanup
  of a partially filled result. `clear` retains capacity. Test for a
  backing allocation before entering list cleanup. A moved list has none.
  A reserved empty list still releases its allocation in the same finally
  block as a populated list. `resize` shrinks from the end or gives each new place an
  independent copy. `add`, `insert` and `append` consume inputs in Core order.
  Use the count given by lowering for spread. A borrowed spread copies only
  the selected implicitly copyable elements. An owned spread takes elements
  and ends the empty container. Never read a moved element again.
* `pop` and `remove` transfer the old value. Shift the remaining elements
  without ending their storage twice. `replace` exchanges with any writable
  place and returns the previous owner. `exchange` evaluates both indices,
  checks them in order even if equal, then swaps without a hook. For
  `insert` the preceding `Bound` owns its error, before the value transfers.
* A slice is a base and count, with access set by the checked loan. Use
  `ReadOnlySpan<T>` or `Span<T>` at compatible synchronous CLR calls. Store
  a typed address and unsigned count in locations requiring persistence,
  where a span cannot be a field or the range exceeds a span. A mutable
  slice permits element changes alone. Check start, end and their order
  before computing a subrange. `Split` admits the count and creates two
  disjoint subranges in one operation. Use bounds proofs only for the exact
  closed extent. Moving native data invalidates no live loan in a verified
  program. An opaque CLR array retains its own CLR identity at the boundary.

## 6. Text, positions and maps

A text points to immutable, well-formed UTF-16 with a length.
The header and UTF-16 storage share one allocation. Compare matching
prefixes in bounded spans and step back to the high surrogate when the
first difference lies in a pair. Hash the same UTF-16 units for keys.
Use span search when the lengths fit a CLR span and retain the full
unsigned range for longer inputs.
When a temporary slice and its loan serve only an immediate byte count,
validate the positions and order at the original slice operation. Count
the borrowed range directly, without retaining the source for a slice.
Count and encode windows of at most Int32.MaxValue / 3 UTF-16 units.
Back up one unit before a split surrogate pair. Decode at most Int32.MaxValue
bytes at a time into the reserved prefix, carrying incomplete input to the
next window. Reject malformed or incomplete final input without replacement.
Data0.cs holds static read-only values for reached literals. Literal
storage lives for the process. Dynamic blocks use atomic counts. Transfer
clears the old owner, copying keeps the block, and a last release frees it.
A join consumes its already evaluated inputs and may reuse a uniquely
owned prefix with enough room. Grow geometrically for repeated extension. Count and
advance whole scalars even across surrogate pairs. Compare scalar numbers,
without normalization. Count bytes by strict UTF-8 encoding and characters
by scalar iteration. `fromCode` and `fromBytes` return absence for invalid
input. Reject malformed native text at entry. Only an error message already
being reported replaces each isolated surrogate by U+FFFD. A library that
explicitly decodes bytes with substitution does so in its own implementation.

A position retains the complete text and a boundary offset. Test for equal
contents before comparing positions, slicing, searching from a place or
converting an offset. A pointer and length match is a fast success only.
Test the foreign-text error before reversed endpoints. `at16` returns absence
inside a surrogate pair or past the end. `offset16` returns the boundary
offset. Start, end, next, previous, code, after, find and findLast share this
rule. An empty search succeeds at the starting position. Use native span
operations for exact matching, prefix, suffix and containment. Split and
literal replaceAll refuse an empty separator. Scan forward over original
matches. Join a list or slice with its separator. `Join` receives the already
evaluated parts. Measure first, allocate once, then fill. Whole-number
formatting preserves every bit. Booleans use the language spellings.

Use shared Unicode 17.0 full default mappings, including expansions and final
sigma, and the 25 White_Space scalars for trim. Include the data only when
used. scripts/unicode.mjs translates the shared compiler’s checked-in
letter rows into constant spans. The script does no casing itself.
Numeric parsing consumes the whole language grammar, with no locale,
whitespace, base prefix or names of exceptional values. Return absence on
invalid input or range. For a float use shortest round-tripping digits at
the original width, closest and then even on ties. Select digits from the
interval bounded by the adjacent rounding midpoints when platform formatting
is insufficient. Use invariant round-trip formatting on spans for CLR
floating types and normalize exponent notation to the language thresholds.
For bfloat16 search the exact rounding interval in UInt128 arithmetic.
Print `-0`, `NaN`, `Infinity` and `-Infinity` explicitly.
Use fixed form for zero and magnitudes from 10^-6 inclusive to 10^21
exclusive in those digits. Otherwise use one leading digit, lowercase `e`,
explicit sign and no exponent padding. Never let a library's native display
format change interpolation.

A map or set has ordered entries and an index table. MapBlock uses
one-based links with zero reserved for missing entries. A set shares the
table and uses a byte for the unused value. A static key policy supplies
hashing, equality and release. Reserve reindexes in insertion order. Use equality on the
actual integer width, boolean or text contents. Use a process-seeded platform
hash of the key. Keep load bounded, rehash on growth and compact in order
when gaps exceed half the entries. Removal leaves a gap, replacement keeps
position, reinsertion appends. Lookup, insertion and removal are expected
constant time with amortized growth. `Find` yields one entry id or the missing
sentinel. Distinguish throwing index, test, copied get and lent get from the
selected operation. `EntryStep` accesses an existing key or value. Iteration
uses first and following over live entries. No pair allocation. Release
from the end, value before key. Return the old value for replace and remove.
A normal put releases the old value and commits the new one even if the
release fails. A set uses only the key path.

### Unknown storage

Managed.cs uses one counted strong root per non-null CLR object, with a
separate tag in any enclosing union. Wrapping a text consumes the taken
text after copying to the platform string. Reading it imports a fresh text.
A copied root keeps the same identity. Ask numeric questions by checking a
round trip in the original numeric domain. Exclude negative zero and
nonfinite inputs from all integer destinations before conversion.

For a large reference object the same field budget applies at the payload
root. Traversal still stops at nested references. Place one pointer at
the start of the aligned allocation and the cleared payload after one
alignment unit, at least eight bytes. A typed descriptor reads that
pointer for its ref properties. The original owner frees both together.
A property attribute can target the ref property. A field-only attribute
requires an actual CLR field and remains refused on such a descriptor.

### Storage at unreachable and narrowed positions

A never result has no CLR return payload. An uninhabited local or element
still needs a legal CLR storage type for its declaration. A byte supplies
that size, never a successful language value. An absent projection has no
payload. A read of its address refers to a stable zero. A verified copy
after narrowing duplicates only the selected arm. Noncopyable arms have
no duplication path, even inside a wider storage record.

A list header, a loan cell and a weak handle cut layout recursion. A weak
handle does not own the payload's release. Dispatch on an interface with
no possible delivery is unreachable after input evaluation. No concrete
signature can be inferred from an absent implementation.

For adjacent concatenation and replacement of an addressable text slot,
evaluate all parts first. The concatenation then ends the overwritten
claim. Reuse the first part's storage only for a unique block at offset
zero with enough capacity. A saved copy, a slice or a repeated part
prevents unsafe reuse. A throwing suffix leaves the destination intact.

### Text replacement and table indexing

Select Text.Append for a replacement with exactly two text operands
already evaluated as literals or transferred claims. Release the former
destination only after both arguments succeed. Reuse the prefix block
only when unique and starting at offset zero. When the two immediately
preceding copies supply the destination and a plain text slot, borrow the
suffix and transfer the destination directly. Double available storage on
growth. Reallocate only when the suffix uses a different block. Otherwise
copy into fresh storage before releasing the old claim.
For all signed and unsigned integers through 64 bits, count decimal digits
including any sign and write directly to the final span with invariant
TryFormat. Mixed joins carry integer bits and sign until that write.
For one integer among text inputs compute the decimal width and
total length once. Write the digits between the text ranges in the final
allocation, consuming each claim in input order. Other single parts use
Text.Single. General joins retain the ordered part list.
The one-unit search uses a span within the CLR length range. Compare
valid UTF-16 by scalar order at the first differing unit, placing a
supplementary code point after every BMP scalar. For a table multiply
the unsigned hash by capacity and select the high 32 bits for every
bucket access, including removal, compaction and rehash.

A straight-line Get can offer its numeric link to a later Put. Never
retain an address or change a table on read. Before using the hint check
the current range, live bit and key. Otherwise repeat the ordinary search.
Text parts are read by reference and release each source claim once.
TextBlock initializes its header and writers fill the entire visible range
before exposure. Unused capacity is never readable as text.

An integer quotient or remainder by a nonzero literal other than signed
minus one uses the CLR operator at the selected width. Keep the runtime
zero and signed-minimum rules for every unproven divisor.

### Read-only projections and empty owners

For a call input, slots/lending.ts uses the verifier's spare bit on the
copy. Bind a scoped readonly reference at the original evaluation point,
including for fields in native objects. The verified loan covers the
call and the object's storage. Omit the temporary's acquisition and
release together. A later argument that changes the place requires the
original snapshot. The callee's identity and result do not decide this.

Plain bits need no claim. A stored frame cannot hold a CLR byref.
A borrowed union descriptor has no whole union cell. An owned widening
installs a different representation and consumes its input. Keep storage
for these conversions until they can use the descriptor ABI throughout.

A comparison operand or named constant initializer is distinct from a call input.
An implicit direct owned field or active arm of an immutable value input
can bind by reference for comparisons or for a constant whose uses only
test, compare or copy it. A loan supplying a call still requires the spare bit.
Keep the root alive through the invocation. Explicit copies and language
cleanup retain independent storage.

A union end selects the active payload by tag. Zero owns no payload.
A whole union transfer or completed end invalidates only its tag. Inactive
payload bytes have no meaning. Never read or release them through an old
tag. A partial move still clears the selected owner in its enclosing arm.
A record with several independently testable owners may clear the row
once when every field is inactive. A literal text or position needs no
count change. Lists and maps check allocation, including reserved empty
containers. Unknown or indirect storage keeps ordinary end order.


An empty list literal installs the default descriptor. Adding an element
to a full one-element list with stride at most 16 bytes grows it to four
slots. Explicit reserve and fixed array initialization are unchanged.
A record copy constructs each field once. A union copy duplicates the
active retained payload directly into a fresh value. For a copy or
materialization of a loan, start with one empty result, fill its selected
field and set the tag after the field is ready. A move-only arm
cannot be copied and the scalar path needs no field operations.

## Storage and bounds

Keep the full unsigned count in list, slice and text storage. Use Span<T> or ReadOnlySpan<T> for a synchronous, contiguous, layout-compatible range whose length fits Int32. A view ends before the underlying address can move or be released. Where an existing traversal admits chunks, advance by the consumed count without splitting a scalar or changing the order of effects. A retained range, an address that crosses suspension and an unmanaged field cannot contain a span or managed reference.

Use the actual inline carrier for constant extents. Index the carrier directly where its concrete type, address stability and C# escape scope permit this. Do not copy a readonly receiver to obtain a mutable reference. Zero extent, a generic storage parameter and wide backing retain their representations. Use no allocator, pool, boxing or pin to manufacture a temporary local reference.

A Core Bound is evaluated at its source site, with the original unsigned index and logical count. There is one observable check. Failure throws Fault(Messages.Bounds) at that site before any later effect. An access proved in range or dominated by that bound consumes the proof. Preserve the two endpoint checks and reversed-range failure for subranges. Use a platform check alone only when it yields that failure with the same location, recovery and cost. When an explicit guard and indexed operation are adjacent, use the checked indexer if optimized code has one range branch on both supported compilation paths. Otherwise keep the proof and the minimal unchecked access. Never catch an exception from an index expression, callback or right-hand side as a bounds failure.
