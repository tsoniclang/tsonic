# 2. Values

Tsonic owns native memory for lists, text and objects.
Its comparison with managed storage is in [measurements](https://github.com/tsoniclang/tsonic-csharp/blob/ceb9e2594b5fdc7941916e919cee83bf6cc019dd/docs/design/measurements.md),
sections 3–10. It does not require a change to source-level ownership.

## 1. Files

Layout determines size, shape, boxing, unions and views. The modules in src/emit/types turn these decisions into declarations. Constants use emit/values/constant.

| Folder | Files |
| --- | --- |
| `src/runtime/storage/` | `Allocation.cs` owns aligned allocation, `Root.cs` retains managed objects, `Cell.cs` owns stable storage, `TextBlock.cs` retains immutable characters. |
| `src/runtime/collections/` | `List.cs`, `Slice.cs`, `Entries.cs` and `Map.cs` own storage and operations. A set uses the map entries with a byte value. |
| `src/runtime/text/` | `Text.cs` owns scalar access and construction, `Position.cs` checked offsets, `Encoding.cs` strict UTF-8 and UTF-16, `Search.cs` search and replacement, `Case.cs` default mappings, `Format.cs` interpolation and `Parse.cs` number grammar. |
| src/runtime/numbers/ | Number.cs implements edge cases and conversions, SmallFloat.cs handles half formats and NumberText.cs writes numeric parts. |

## 2. The form of each type

Index demanded layouts by closed `TypeId`. Reserve each identity before
its dependencies. Take inline edges only from part 24 `selection.contents`.
Choose physical indirection, then size, offsets, alignment, stride, empty
storage and the implementation of permitted copy and end operations.
Use checked size arithmetic before allocating or addressing. Empty values
have distinct addressable storage where an address is needed. Native
allocations contain no untracked GC reference. Record layout by the order in
`recordLayout` and class layout by the order in `classLayout`. Expression
order is independent of field order.

Use the selection’s labelled parts, release groups, exposure, crossing, loan and end
marks. Only propagate private storage needs along owning edges. Use its
activeType on the whole constant and optionalPayload on the closed type
in layouts, callbacks and both CLR boundaries. Do not inspect union arms to recover either answer.
C# needs no bindingType query. It emits the supplied places and follows no binding path.
For `class Node { children: Node[]; constructor(){this.children=[];} }`
use `struct Node { public ListHeader<Node> Children; }`. List storage cuts
inline recursion. Storage grants no copies, finish or thread permissions.
Read TypeEvidence for copy and thread rights. Use the selection's Finish
mark. ClassForm.reference governs
identity. Respect compares, fixed, encoded and the device fields at their
respective native boundaries.

Dispatch ClosedType by part 0, Declarations, values and entry points. Primitive uses section 2,
StaticValue contributes argument bits only. Class and Record use layouts.
InterfaceType and Function use part 4. Union uses section 4. Library uses
the closed arguments and these native families.

| LibraryFamily | Native form |
| --- | --- |
| Array, List, Slice, Index | Fixed carrier, growing block, range, unsigned index |
| Shared, Weak, Atomic, Mutex, Guard | Strong or weak claim, atomic cell, lock cell or guard of part 5 |
| Task, Sequence, AsyncSequence | Job, cursor or asynchronous cursor of part 5 |
| Error, Map, Set, Position | Frozen error, indexed table with or without a value, retained text and offset |
| RegExp, Match, Unknown | Pattern instructions, match ranges or tagged value |

An absent category selects an ordinary declared layout. Value selects native value
storage, Owner a transferred resource and Handle a retained CLR identity.
Use form.external for the provider. Verify its public fields at their
declarations. Private fields are internal. Keep frozen and restricted separate.

| Form | CLR storage |
| --- | --- |
| `int8`, `int16`, `int32`, `int64` | `sbyte`, `short`, `int`, `long` |
| `uint8`, `uint16`, `uint32`, `uint64`, `Index<N>` | `byte`, `ushort`, `uint`, `ulong`, checked unsigned index value |
| `float16`, `bfloat16`, `float32`, `float64` | `Half`, a 16-bit struct carrying bfloat16 bits, `float`, `double` |
| `boolean` | `bool` in CLR code, a canonical 0 or 1 in storage |
| `Absence`, `Entry` | Empty tag or a collection position with a distinct missing state. |
| `void`, `never` | No data. A path returning normally from a verified nonreturning operation violates its contract. |
| `Error` | Immutable message and originating operation for a fault. Part 3 preserves both during transfer. |
| `Unknown` | Tag and payload under Unknown storage. The inner absence tag can occur in a present wrapper. |

## 3. Classes and records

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
  follow field and handle policies. Implement copies only at the supplied operations.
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
  struct with managed fields lives in a typed managed cell. For
  `let b=copy(a); edit(b.n)` use `var b=new Cell<Value>(a.Value);
  Edit(ref b.Value.N);`. The field is in b's distinct value storage.
  Copying a reference field retains the same CLR object. Move the cell claim.
  For `b.inc()` call `b.Value.Inc()` on that cell by reference on both exits.
  No unboxing, defensive copy or writeback.

Give each closed record and class its declared fields, including private
ones. Use the constructor receiver and complete construction proof
of part 24, State. Group only a proven run, in store order. Otherwise
emit each operation. Preserve the identity allocation and partial ends.
For `{b:f(),a:g()}` write `B=F()` before `A=G()` even in layout A,B.
Indirect storage gives a value record no identity.

## 4. Absence and unions

Use one tag per closed alternative in a union. Reserve the zero-initialized
state for absence where present. A pure null has no payload. Never encode
absence by sacrificing a valid value, including zero, a present null in
`Unknown`, or an empty sequence. Closed alternatives that collapse to one
type use that type. For simple optional scalars a native presence bit and
value are enough. Emit an explicit offset of zero even for one scalar
payload. Request inlining of the conversion from a CLR nullable
to the tag and payload so that a scalar test can consume the presence
bit directly. Keep a lone retained or erased handle sequential to avoid
introducing a loader cycle. For other alternatives place the tag before an aligned
payload sized to the largest arm, using a closed unmanaged struct. Only
the selected arm can be accessed, copied, moved or released. No overlap of
CLR reference fields. Use an address for a large result after the final
successful exit. When an owned union temporary immediately transfers
to the same typed result at a synchronous return, install its producer
directly in the result slot. Keep the exit jump and every cleanup. The
root owns that result until the last successful exit. A move clears the old storage ownership even when the
tag remains meaningful for an enclosing value.

Use Test's closed arms even when none match. For `let y:U=x` read the
answer of `conversion(id)` for Widen, including the possible arms, payload, absence and access. Translate
each present arm to its target tag, for example `U.Wrap(Detach(ref x))`.
Preserve an existing interface delivery. Use the checked optional payload
only for a genuine two-way optional. Null and undefined share absence.
[Part 3](03-loans-and-releases.md) owns lent unions. Interface and function
values have separate data and dispatch identity, described in
[part 4](04-functions.md). TypeEvidence, ClassForm and EndKind have
separate uses. Never infer their answers from the absence of GC references.

A stored frame cannot hold a CLR byref. A borrowed union descriptor has
no whole union cell. Give owned Widen its own storage for the conversion.

A union end selects the active payload by tag. Zero owns no payload.
A whole union transfer or completed end invalidates only its tag. Inactive
payload bytes have no meaning. Never read or release them through an old
tag. A partial move still clears the selected owner in its enclosing arm.
A record with several independently testable owners may clear the row
once when every field is inactive. A literal text or position needs no
count change. Lists and maps check allocation, including reserved empty
containers. Unknown or indirect storage keeps ordinary end order.

## 5. Fixed arrays

For `let a:int32[2]=[1,2]` and `unfilledArray<int32,2>()` use the same
closed carrier and stride. Only the initialized range differs. Keep the
same layout in every module, access and provider conversion. A copied
public `int[]` is a checked boundary conversion, never an internal layout.
Part 10 covers empty claims and unfilled payload bytes.

* `T[N]` has a closed unsigned count. Use an inline array of unmanaged fields
  for a positive small count, an empty marker for zero and a single native
  block for large counts. No inline element is required for `T[0]`. A
  nested array uses the actual element stride at each dimension. The first
  extent is outermost. A fixed array has one owner even when its bits could
  be copied. Zero construction follows `ArrayFill` and the zero rules of
  the closed element, including an absent tag.

## 6. Lists and slices

The initial specialization uses ListBlock<T, Policy>. PlainItems has
no release cost. TextItems retains a text on copy and ends it on release.
For a move-only class or record use one closed `M0.Rn` per payload
identity shared by list, map, mutex and shared storage. Its `End` runs the
same checked end as a local. A requested but missing verified copy is
a compiler defect. An incompatible provider is a link issue. Neither
becomes a language failure. Removal returns the displaced owner.
For `xs[i]=v` hold v, end the old owner, then install v once even on
failure of that end. Use the Replace route in part 3. In contrast,
`replace(xs[i],v)` transfers the old owner to the caller without ending it.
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

* Counts of lists, maps and sets are `uint32`. Check proposed count and
  allocation size in wider arithmetic before growth. Never truncate a
  count. Exceeding the representable count exhausts storage and ends the program.
* `T[]` is one owner of a backing handle, unsigned count and capacity.
  The handle addresses contiguous elements. Grow in one
  allocation per reserve, computing byte size at native width. Move existing
  elements without copying ownership or running hooks. Reallocation
  invalidates old addresses. Initialize reserved slots before increasing
  the live count. Keep initial counted construction zeroed for cleanup
  of a partially filled result. `clear` retains capacity. Test for a
  backing allocation before entering list cleanup. A moved list has none.
  A reserved empty list still releases its allocation in the same finally
  block as a populated list. `resize` shrinks from the end or gives each new place an
  independent copy. `add`, `insert` and `append` consume inputs in checked order.
  Use `extra` from builtAppend or builtAppendOwned. For `[...xs,f(),g()]`
  the leading append reserves two extra slots. Keep transferred elements
  separate from copied ones. Apply section 7 at a linked Write.
* `pop` and `remove` transfer the old value. Shift the remaining elements
  without ending their storage twice. `replace` exchanges with any writable
  place and returns the previous owner. `exchange` evaluates both indices,
  checks them in order even if equal, then swaps without a hook. For
  `insert` the preceding `Bound` owns its error, before the value transfers.
* A slice names a base and count, with access set by the checked loan. Use
  `ReadOnlySpan<T>` or `Span<T>` at compatible synchronous CLR calls. Store
  a typed address and unsigned count in locations requiring persistence,
  where a span cannot be a field or the range exceeds a span. A mutable
  slice permits element changes alone. For `xs.slice(i)` check the start against the count.
  For `xs.slice(i,j)` check order before the upper bound, as in part 0,
  builtPart. Add the offset only after the checks. `Split` admits the count and creates two
  disjoint subranges in one operation. Use bounds proofs only for the exact
  closed extent. Moving native data invalidates no live loan in a verified
  program. An opaque CLR array retains its own CLR identity at the boundary.

An empty list literal installs the default descriptor. Adding an element
to a full one-element list with stride at most 16 bytes grows it to four
slots. Explicit reserve and fixed array initialization are unchanged.
A record copy constructs each field once. A union copy duplicates the
active retained payload directly into a fresh value. For a copy or
materialization of a loan, start with one empty result, fill its selected
field and set the tag after the field is ready. A move-only arm
cannot be copied and the scalar path needs no field operations.

## 7. Text and positions

Keep `Text` with `TextBlock*`, first and unsigned units. One allocation holds
the header and contiguous well-formed UTF-16. The header holds the
claim count and capacity only, 16 bytes on a 64-bit CLR. The units
start immediately after it. Compute their address from the current
block at each use so no interior pointer survives a resize.
Empty uses no allocation.
Data0.cs owns process-lifetime literals. Count dynamic claims on copy,
clear the source on transfer and free on last release. A view keeps its block.
Use the limits in Storage and bounds below, including at a CLR boundary.

Use part 0, Results and Language faults for text, position and join operations.
Share text equality between comparisons, map keys and position checks.
Reject unequal lengths first. Accept identical ranges, otherwise compare
the exact UTF-16 units. Keep the length check inline. Position equality
still validates the source before comparing offsets.
For ordering compare with spans, stepping back to the high surrogate if a difference
lies inside a scalar. Hash equal UTF-16 sequences alike. Positions retain
the whole text and a boundary. Check contents before the range. Use span search on exact units.
For strict UTF-8 conversion use bounded windows that fit the output count.
Carry incomplete input across windows. Never split a scalar on encoding.
For `s.slice(a,b).byteCount` keep both checks at slice creation. Count
over borrowed storage only when part 24 permits both the sole read loan
and its input here. For the same pair of grants on a Join of one integer,
its signed decimal width is the UTF-8 byte count. Compute the count at
the producer, preserving its failure edge. No temporary text is acquired.
Keep a stored or reused text, its loan and all its ends.

Use part 24 `unicode()` for casing, folds, context and sets. Generate
read-only spans for demanded tables and compare to that query. Identifier
tables do not supply runtime data. For `"ß".upper()` use the expansion row.
For `int32.parse(" 1")` scan the part 0 Parse grammar before conversion.
Use invariant, correctly rounded conversion at the requested width.
Format from the original bits. Use shortest round-trip digits with the
tie and notation rules of Join of a float. Write to the measured span.

### Text replacement and table indexing

Use part 0, Prefix links and Capacity and cost. Index `prefix(write)` by
step. Use Direct or the Arm store selected by the executed choice.
Preserve every transfer and Widen tag. A choice of suffix needs no new
prefix. Read `canGive` at the supplying Copy or first copying append.
Without permission, including no link, emit Copy and Join or ordinary
list construction at their own steps. For `s=s+s` use two reads.
For `s=s+indentOf(s)` finish the call first. Obey the supplied bit.
Count any text claim retained by the call when testing uniqueness.

In `emit/slots/prefixes.ts` carry the grant through Direct and Arm links.
Only mixed choices need a local flag. Set it on each decisive Arm store.
A nested mixed arm leaves its own selected value in that flag.
For a granted Copy the text temporary starts empty. Omit a granted first
copying append. Subsequent operations prepare just the suffix in their
ordinary slots. An immediate Join can omit its empty first part.
Keep the snapshot in the occupied destination. Save the indices and
active payload. Evaluate operands, check counts and prepare
each suffix at its step, including element claims. Preserve these locals
and their occupancy over waits. On failure or close before Replace leave
the destination intact and run the indicated cleanup on prepared values.
For `s=s+(p?part():".")` evaluate `var tail=p?Part():Dot;` before any
mutation. For `xs=[...xs,f()]` a failing F leaves xs available.

At Replace alone substitute the destination for the prefix copy and its
matching disposal. Require writable unique storage at offset zero with
sufficient alignment and no pinned address or overlapping input for reuse.
Grow that allocation geometrically if short. Refresh the pointer. Otherwise
allocate once and copy the prefix once into private storage, preserving
all views. A new list beginning with its sole spread reserves the exact
final size including extra. Fill the appended range once in order.
Move the resulting descriptor into the held input. Follow Install once,
including its tag and any failure suffix. Keep all other projected work.
For `s=s+"!"` use `Text.Extend(ref s,h.Take()); h=s.Take();`
before installing h. For a list use `xs.AppendOwned(0,h.Take()); h.Set(xs.Take());`.
Both leave the old descriptor empty for the existing release and Install.
The held suffix is already text. Copy its units once and end its claim.
An empty suffix can still own storage and must release that claim.
For nonempty input use the source block at its saved offset and the
private destination block at offset zero after any growth.
For `s += piece` with untagged text, a granted first Copy and `here`
for both Copies into Join and Join into Write, omit the three temporary
homes if Replace leads straight to Install. At that Install emit
`Text.Extend(ref s,piece.Copy());`. Keep the suffix claim through the
copy of its units, including when the two texts share a block.
Use the ordinary held input for a choice or any intervening work.
Charge linear native units and elements only for the permitted chain,
including the initial size and a private copy on renewed sharing.

For decimal integer output through 64 bits, count digits
including any sign and write directly to the final span with invariant
TryFormat. Mixed joins carry integer bits and sign until that write.
For one integer among text inputs compute the decimal width and
total length once. Write the digits between the text ranges in the chosen
buffer, consuming each claim in input order. A single text transfers
directly. Use Text.Single for one formatted value. General joins retain
the ordered part list.

The one-unit search uses a span within the CLR length range. Compare
valid UTF-16 by scalar order at the first differing unit, placing a
supplementary code point after every BMP scalar. For a table multiply
the unsigned hash by capacity and select the high 32 bits for every
bucket access, including removal, compaction and rehash.

Text parts are read by reference and release each source claim once.
TextBlock initializes its header and writers fill the entire visible range
before exposure. Unused capacity is never readable as text.

## 8. Maps and sets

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
selected operation. For `m.set(k,(m.get(k) ?? 0) + 1)` keep both calls
and all argument and end order. Only the runtime remembers a number.
Get puts the one-based entry number or zero into one thread-local uint.
Put can try this number before hashing. Take a local copy and check
range, liveness and equality with the actual key in the actual map.
Compare text keys with the equality from §7.
On any mismatch do the normal lookup. One thread may read any number
of maps. Several readers never write the table or each other's number.
The number carries no address or right, even across reentry, suspension,
compaction or a change of thread. Isolate a failing end from plain assignment.
Request inlining for Search and Put. This lets the JIT keep a loop's
table address and the thread-local cell in registers during ordinary
lookups and insertions.
`EntryStep` accesses an existing key or value. Iteration
uses Advance with Entry over live positions. No pair allocation. Release
from the end, value before key. At destruction free both buffers
directly if neither key nor value policy has any release work. A clear
on a surviving table still removes every live entry. Return the old
value for replace and remove.
For `m.set(k,v)` on a miss append one entry. On a hit retain the stored key
and its position. Release the incoming duplicate key claim. Hold v until the
old value has ended, then install v once even on failure. Part 3 gives the
failure order. A set uses only the key path. For `m.set(a,x); m.set(b,y);
m.remove(a); m.set(a,z)` two successful `m.TryNextLive(ref scan,out at)` calls give b
then a, even across compaction. A CLR dictionary at the public boundary
cannot supply the language iteration contract inside a body.

## 9. Shared, Weak, Atomic and Mutex

[Part 5](05-tasks-and-threads.md#10-threads) gives the representation and end of each handle.

## 10. Copies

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
a transferred range use `Span.CopyTo` in windows within the signed limit.
Retain borrowed elements with owners individually. Moving the sole source
into a fresh empty destination transfers its allocation. Destructuring
clears detached ranges before ending the source.

### Read-only projections and empty owners

Read `nesting(verified,reads).at({operation,order})` as in part 24, Files.
Request once per body. Use Ordered for left-to-right value reads and Late
for delayed or mixed reads. Nest a consecutive suffix with `here`.
Only a use of the whole slot qualifies, whether named directly or as
the root of a whole place. A destination write is never a read.
Use `original` independently for the indicated implicit copy via the
supplied forwarding path. Keep all checks, conversions and physical ends.
Without that answer `read(copy(x))` uses `Read(in tmp)`. A Borrow takes
a reference. For `const n=x.n; edit(x); use(n)` emit
`var n=x.n; Edit(ref x); Use(n);`.

An owning call still consumes its copy. In the emitted CLR code alone,
`read(copy(items[i]))` can reduce to `items.Element(i).Data` when the
entire direct callee reads that Shared payload, forwards the plain value
and ends the copied handle once. Require adjacent copy and take, a live
list element, no owned payload parts, effects, other uses or hooks.
Keep the bounds check and the original evaluation point. This removes
an unobservable retain and release pair. It grants no new loan.
The element must keep the payload alive through the read. A chain of
plain assignments into the result and a release in the return's finally
preserve that condition. A change of the value, a user branch, a possible
failure in the accessor or another end prevents the reduction.

## 11. Constants

A taken aggregate constant constructs fresh objects for each component.
Fixed arrays and lists use the same recursive initializer for each child,
including cells with a release policy. Start empty arrays without a seed.
The zero tag denotes null. For a nested zero array, fill with independent
copies of its seed and end the seed once. A sparse replacement ends the
displaced value and installs the new claim without copying it.

Form `((ulong)high << 32) | low` and keep the selected low bits for
Scalar, including Boolean. Text uses literal storage, Pattern uses its
expression and flags, Absence the empty state. Keep the exact integer or IEEE bits from closed constants, including negative
zero, subnormals and special values. No spelling round trip through a host
double. `Aggregate` constructs components in order. `FilledArray`
zeroes storage and applies its ChangedElement rows in order. A
`Callable` uses the selected target, a pattern its text and flags.
Each reached module constant has one lazily initialized unmanaged cell.
Use the ordinary projection path from that stable address. Materializing a
nested fixed array creates separate inner blocks even for zero rows. Apply
sparse overrides after ending the replaced default row. A verified element
projection uses `Element` after the checked, proved or explicitly acknowledged access of [part 10](10-target-access.md). Runtime
operations with their own bounds obligations use `At`.
Share equal constant data when identity and the checked access permit it.
Never write a decimal literal that the C# compiler would fold differently
or reject before a runtime branch can be taken.

## 12. Sizes

Use the platform ABI's natural alignment for native fields, including
pointer fields, and explicit padding when a generated view spans fields.
Validate offsets and sizes against the SDK on both target architectures.
Reject an unresolved physical cycle as a compiler defect. A list header,
reference, callable or other indirect edge cuts inline recursion. For an exceptionally
large inline component use dedicated owner storage before enclosing layouts
overflow the CLR's limit. A representation threshold belongs to the closed
type, never the call site. The inclusive limit for in-place **fixed
arrays** is 4096 bytes of elements. A large inline aggregate can be referred
to by address even when one field has a different storage policy.
Budget 256 inline places per closed product. Sum its field occurrences
and their inline contents. Count repeated fields independently. A union
contributes one tag and the largest inline arm contents. Its alternatives
share offset zero. For `{ item: A | B }` with 140 fields each, count
1 + 1 + 140, while `{ a: A, b: B }` needs 2 + 140 + 140. Stop at loans,
references and separately backed children. Compute once per closed shape
from leaves upward, with an explicit stack. Cap sums above the budget.
Exceeding the budget gives the product one native
allocation with typed ref access at eight-byte rounded offsets from
`sizeof`. This budget controls placement, not source acceptance. Unions
store a separately backed arm by its handle. Construction reserves cleared
storage, copying allocates independent backing, a move clears the old
handle, and physical release frees after the children. A field-only marker selects a typed storage cell at the same offset,
as specified in part 10. Explicit alignment above eight bytes also
selects native backing and its matching aligned release. Measure the budget with the large cases.
CSHARP_LAYOUT is reserved. Emitting it requires a demonstrated limit after legal placement choices.

A list header, a loan cell and a weak handle cut layout recursion. A weak
handle does not own the payload's release. An empty local delivery set
does not exclude outside values. Use the rule in part 4.

Keep unsigned counts. A synchronous span requires contiguous compatible storage and signed length. End the view before movement or release. A required span, CLR string or collection too large for the platform exhausts resources and terminates execution under part 0, Level and assumptions. Use Allocation.Length to narrow every required CLR span and collection count, including in generated adapters. Test a count above Int32.MaxValue with no backing access. There is no refusal or language exit. A retained address or unmanaged field cannot contain a span or managed reference.

Use the actual inline carrier for constant extents. Index the carrier directly where its concrete type, address stability and C# escape scope permit this. Do not copy a readonly receiver to obtain a mutable reference. Zero extent, a generic storage parameter and wide backing retain their representations. Use no allocator, pool, boxing or pin to manufacture a temporary local reference.

## 13. Tests

[Part 8](08-tests.md#2-groups) covers conversions, text, storage and maps. Its [cost checks](08-tests.md#6-cost) include replacement and growth.

## Target access

Use [part 10](10-target-access.md) for Bound. The guard and projection
may share a CLR instruction only when it preserves the same fault text,
origin, recovery, timing and cost. Never catch an error from the index
expression, callback or right side as a bounds failure.

## Numbers and conversions

Use [part 0, Scalar operations](../../../../tsonic/spec/current/lld/program/checked-program.md#scalar-operations).
Dispatch on NumericDomain, NumericOperator and ArithmeticPolicy even
where the SDK would promote or mask operands. Use ConversionRule for
casts and Relation with CompareSubject for comparisons.

| Selection | C# implementation |
| --- | --- |
| Positive, Negate, Complement | `+x`, `-x`, `~x` at the selected width |
| Add, Subtract, Multiply, Divide, Remainder, Power | `+ - * / %` with guards below, integer squaring or floating platform power |
| BitAnd, BitOr, BitXor, ShiftLeft, ShiftRight, ShiftRightUnsigned | `&`, bitwise OR, `^`, `<<`, `>>`, zero-fill at the operand width |
| Exact, Wrapping, Checked, IEEE | Exact width result, unchecked low bits, checked helper with Fault, selected floating precision |
| Preserve, IntegerModulo, RoundInteger, TruncateOrFault, RoundFloat | Identity, policy cast, one integer-to-float rounding, guarded integer conversion, one float rounding |
| Equal, NotEqual, Less, LessEqual, Greater, GreaterEqual | `== != < <= > >=` on numbers or checked position offsets. Use IEEE operators even for NaN. |
| Truth, Text, Identity | Only equality and its negation occur. Compare bits, equal contents or actual identities. Text ordering uses builtCompare. |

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
* Use `fails` to emit the error branch. Even without it some CLR
  operators need adaptation, for example minimum remainder by −1.

An integer quotient or remainder by a nonzero literal other than signed
minus one uses the CLR operator at the selected width. Keep the runtime
zero and signed-minimum rules for every unproven divisor.

## Managed storage

For list construction and growth, fill only the added range. The exact
`PlainItems<T>` policy permits Span.Fill in windows of at most Int32.MaxValue
elements. Other policies copy each seed in order, even if release is empty.
Shrink in reverse order. Export managed lists by reading each live Element(i).Value once.
Test a repeated object across import, export and release. Reserve a permanent
cell for each selected lent constant before printing. Read the checked constant
arm, including filled arrays. Do not match by text or representation.

### Unknown storage

Use a closed tag and payload. Store `Text` itself under the text tag.
`Unknown.from(s).asString()` transfers a text claim in and retains the
same range on projection. Store truth and numeric bits with the domain.
Use a counted CLR root only for a foreign object. Keep inner absence
distinct from an absent wrapper. Copy or end by tag. Part 6 handles
native conversion. Part 0, Results governs every projection.

For a large reference object the same field budget applies at the payload
root. Traversal still stops at nested references. Place one pointer at
the start of the aligned allocation and the cleared payload after one
alignment unit, at least eight bytes. A typed descriptor reads that
pointer for its ref properties. The original owner frees both together.
Part 10 places field metadata on the actual storage cell, also for a
reference payload. The field lives on the storage cell.

### Storage at unreachable and narrowed positions

A never result has no CLR return payload. An uninhabited local or element
still needs a legal CLR storage type for its declaration. A byte supplies
that size, never a successful language value. An absent projection has no
payload. A read of its address refers to a stable zero. A verified copy
after narrowing duplicates only the selected arm. Noncopyable arms have
no duplication path, even inside a wider storage record.
