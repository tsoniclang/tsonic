# 2. Values

[Forms in C#](../lowering.md) selects the representation. This part defines its obligations.

Use managed memory throughout. Part 3 specifies retained locations.
Only the checked program grants ownership and release rights.

## 1. Files

Layout determines size, shape, boxing, unions and views. The modules in src/emit/types turn these decisions into declarations. Constants use emit/values/constant.

| Folder | Files |
| --- | --- |
| `src/runtime/storage/` | `Capacity.cs` checks sizes. `Loan.cs` represents managed locations. `Handles.cs` implements public leases. |
| `src/runtime/collections/` | `List.cs`, `Slice.cs`, `Entries.cs` and `Map.cs` own storage and operations. A set uses the map entries with a byte value. |
| `src/runtime/text/` | `Text.cs` owns scalar access and construction, `Position.cs` checked offsets, `Encoding.cs` strict UTF-8 and UTF-16, `Search.cs` search and replacement, `Case.cs` default mappings, `Format.cs` interpolation and `Parse.cs` number grammar. |
| src/runtime/numbers/ | Number.cs implements edge cases and conversions, SmallFloat.cs handles half formats and NumberText.cs writes numeric parts. |

## 2. The form of each type

Reserve each demanded closed TypeId before its dependencies. Use only part 24
selection.contents for inline edges. Choose indirection before size, offsets,
alignment, stride, empty storage and permitted copy and end operations.
Check sizes before allocation or addressing. Give empty values distinct cells
where identity matters. The CLR tracks every field with a managed reference.
Use recordLayout and classLayout order independently of evaluation order.

Use the selected labelled parts, release groups, exposure, crossing, loan and
end marks. Propagate private storage needs only along owning edges. Use activeType
on whole constants and optionalPayload on closed types in layouts, callbacks and
both CLR boundaries. Never reconstruct those facts. Project by places and supports.
For Node containing Node[], apply §12 even when its closed storage contains an array.
Only TypeEvidence grants copy and thread rights. Use the selected Finish mark and
ClassForm.reference for identity. Respect compares, fixed, encoded and device fields.

For ClosedType use §2 for Primitive, bits only for StaticValue, layouts for Class and Record,
part 4 for InterfaceType and Function, §4 for Union and closed families below for Library.

| LibraryFamily | Native form |
| --- | --- |
| Array, List, Slice, Index | Fixed or growable managed array, range, unsigned index |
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
| `int8`, `int16`, `int32`, `int64`, `int128` | `sbyte`, `short`, `int`, `long`, `System.Int128` |
| `uint8`, `uint16`, `uint32`, `uint64`, `uint128`, `Index<N>` | `byte`, `ushort`, `uint`, `ulong`, `System.UInt128`, checked unsigned index value |
| `float16`, `bfloat16`, `float32`, `float64` | `Half`, a 16-bit struct carrying bfloat16 bits, `float`, `double` |
| `boolean` | `bool` in CLR code, a canonical 0 or 1 in storage |
| `Absence`, `Entry` | Empty tag or a collection position with a distinct missing state. |
| `void`, `never` | No data. A path returning normally from a verified nonreturning operation violates its contract. |
| `Error` | Immutable message and originating operation for a fault. Part 3 preserves both during transfer. |
| `Unknown` | Tag and payload under Unknown storage. The inner absence tag can occur in a present wrapper. |

### Operand placement

Before construction, use Nesting.at(Site(operation, order)) on each Verified.uses
entry, including callee, receiver and place. Require the exact producer, a grant
here and one eligible use. Respect original reads and intervening evaluations.
Each value has one home, its slot, the checked destination of part 3 §6 or the
expression at that use. Verify each selected producer has exactly one consumer.

For `f(a+b,c)` build the sum at its input only when the grant, failure boundary
and CLR evaluation order agree. In `f(a[i],change(a))` check and read before the
change. Keep storage for a retained place, repeated read, required mutable input,
pending claim or different exit work. Preserve take, clear and installation at
the checked handoff. An omitted slot has no assignment, declaration or end.

## 3. Classes and records

* Use structs for ordinary products. One closed type name belongs to
  each selected layout. Class names, record aliases and fields keep their
  source spelling. Resolve actual collisions once. Apply the same names
  to projections, stored locations, initializers, conversions and ends.
  A closed CLR value type may have partial declarations for methods. A reference class has one managed
  object with typed fields. Identity follows the reference through moves.
  The transferable owner denotes that object, including where unrelated
  concrete classes meet. A typed field in the object holds the closed
  product. An empty owner has no object. Compare by reference.
  Larger value products have
  typed managed backing under §12. Only declared identity is observable.
* Materialize fields in layout order once their operands have been
  evaluated. A copied mutable value gets independent storage. For
  `let b=copy(a); edit(b.n)` use a distinct b, copying reference fields
  according to their own policies. A foreign struct containing CLR
  references can be stored directly. Call its mutating method on the
  original cell, also on failure. Avoid boxing and defensive copies.
* Use managed links at indirect edges in recursive products. Never alias
  an unrelated scalar header over a typed field. Move the original
  reference, transfer its obligations and vacate the old place. Do not
  traverse or release children on the move.
* Foreign managed references remain typed references. A disposable
  keeps its checked release protocol, including on partial construction.
  Exhausted storage and unrepresentable dynamic allocation sizes are
  terminal platform resource failures under shared part 0.

Give each closed record and class its declared fields, including private
ones. Use the constructor receiver and complete construction proof
of part 24, State. Group only a proven run, in store order. Otherwise
emit each operation. Preserve the identity allocation and partial ends.
For `{b:f(),a:g()}` write `B=F()` before `A=G()` even in layout A,B.
Indirect storage gives a value record no identity.

## 4. Absence and unions

Reserve zero for absence where present. Preserve every valid value including zero,
a present null in Unknown and an empty sequence. Collapse one closed arm to its
type. Select T? for a simple optional scalar before constructing expressions.
Read HasValue and only the proven payload. Require support across the connected
representation, including calls and storage. A mutable arm location or a
non-nullable generic constraint can require a tag and separate typed fields.
For general sums use one tag per closed alternative, no overlapping fields and
§12 for size. Absence has no payload. Its unit reads as zero or a shared readonly
zero for a loan. Project only the active arm.

For immediate synchronous transfer to a result of the same type, install the owned
union producer there. Keep every observable cleanup and result ownership through the
last successful exit. Vacate the old owner even if an enclosing value needs its tag.

Use Test's closed arms even when none match. For `let y:U=x` read the
answer of `conversion(id)` for Widen, including the possible arms, payload, absence and access. Translate
each present arm to its target tag, for example `U.Wrap(Detach(ref x))`.
Preserve an existing interface delivery. Use the checked optional payload
only for a genuine two-way optional. Null is the absence arm.
[Part 3](03-loans-and-releases.md) owns lent unions. Interface and function
values have separate data and dispatch identity, described in
[part 4](04-functions.md). TypeEvidence, ClassForm and EndKind have
separate uses. Never infer their answers from the absence of GC references.

Keep CLR byrefs out of frames. A union loan has no whole cell. An owned Widen has its own storage.

A union end selects the active payload by tag. Zero owns no payload.
Clear the old payload when taking or ending the whole union, so that
stale references cannot retain a graph. A partial move vacates only
the selected owner. Preserve the tag as required by enclosing operations.
Never run cleanup on an inactive arm.

## 5. Fixed arrays

For `let a:int32[2]=[1,2]` and `unfilledArray<int32,2>()` use the same
closed carrier and stride. Only the initialized range differs. Keep the
same layout in every module, access and provider conversion. A copied
public `int[]` is a checked boundary conversion even when the internal
backing has the same CLR array type. A type parameter for a closed
extent carries its constant directly. Never infer extent from byte sizes.
A by-value provider conversion uses the closed width and a safe
element loop. Pass a compatible inline row by span for a synchronous
loan. Never copy a writable input to simulate a span.
Part 10 covers empty claims and unfilled payload bytes.

* `T[N]` has a closed unsigned extent carried by the generated type.
  A positive extent uses one generated `[InlineArray(N)] struct VN<T>`
  for the width. Use the same closed form for parameters, results,
  locals, fields and nested rows. Index the actual variable with the
  built-in indexer and use its span conversion for a call. Never return
  a ref to the receiver of a struct instance method. Plain row copies
  are value copies. Where an element has its own copy or end duty,
  apply that policy per live element in the order of part 3.
  Choose the layout once under §12. Count the full product of extents
  and element places, including repeated nested rows. A recursive edge,
  a row exceeding the remaining 256-place budget or a projected place
  kept beyond its frame uses a managed array with the same checked
  extent. Unknown retention uses that general form. Preserve this choice
  through every member of a representation group. A zero extent has
  no element and no InlineArray attribute.
  Store the inline value directly in the fixed row. Generate static
  span projections on its width type taking the actual row by ref
  or in. Index the inline field itself for element projections. Use
  the original cell for a retained projection if the containing object
  already owns the entire row. A row requiring a separate lasting
  slice uses the managed backing. A zero row projects an empty span.
  Keep one owner and track the live range during construction and
  unpacking. Nested rows have independent storage. The first extent is
  outermost. Use ArrayFill and the closed zero rules, including absence.
  The unfilled operation never exposes uninitialized managed references.

## 6. Lists and slices

Follow the storage group in [Forms in C#](../lowering.md). Query
`storage(program, selected)` once. For each list slot use
`needs(group(selected.loans.nodes.slot(body, slot)))` from part 24 §3.
Null selects array and count. Every owner of a group uses one layout.
Pass a synchronous unretained read input by ReadOnlySpan over that layout.
If the input projects a range for a managed slice consumer, carry the
owner and bounds in Slice instead. A stack span cannot supply its owner.
For an array actual use the selected array and its length. A counted
array supplies its current range. Pass an existing slice directly.
For example, in `describe(xs: string[]) { return listed(xs); }` where
`listed` joins a Slice of strings, the read parameter keeps the backing
for that call without copying elements or extending access rights.
A visible item end or independent item copy uses the checked policy.
Use the same element policy in all containers.
Plain elements, including text, require no release operation.
For a move-only class or record use one closed `M0.Rn` per payload
identity shared by list, map, mutex and shared storage. Its `End` runs the
same checked end as a local. A requested but missing verified copy is
a compiler defect. An incompatible provider is a link issue. Neither
becomes a language failure. Removal returns the displaced owner.
For `xs[i]=v` hold v, end the old owner, then install v once even on
failure of that end. Use the Replace route in part 3. In contrast,
`replace(xs[i],v)` transfers the old owner to the caller without ending it.
Append transfers owned elements without retaining them. Empty each
transferred position before ending the remaining elements in reverse.
A default or moved owner has no live elements. Keep slices rooted in the
original storage, independent of later assignments to the source variable.
A view neither owns nor releases elements.

* Counts of lists, maps and sets are `uint32`. Check proposed count and
  allocation size in wider arithmetic before growth. Never truncate a
  count. Exceeding the representable count exhausts storage and ends the program.
* The growable addressable form of `T[]` has a managed array and an unsigned count. Check arithmetic
  before reserving capacity. Grow geometrically, moving the live prefix
  without a hook or added claim. Initialize before publishing count.
  A verified resize cannot invalidate a live element loan. Keep unused
  slots clear of stale references. Clear retains capacity. Shrink from
  the end. For growth by resize copy the seed independently per slot.
  `add`, `insert` and `append` consume inputs in checked order.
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
  a managed array, starting offset and unsigned count for persistence.
  A mutable
  slice permits element changes alone. For `xs.slice(i)` check the start against the count.
  For `xs.slice(i,j)` check order before the upper bound, as in part 0,
  builtPart. Add the offset only after the checks. `Split` admits the count and creates two
  disjoint subranges in one operation. Use bounds proofs only for the exact
  closed extent. Moving native data invalidates no live loan in a verified
  program. An opaque CLR array retains its own CLR identity at the boundary.

An empty literal uses the empty value of its chosen representation. A growable
array allocates on first demand. Preserve explicit capacity requests.
A record copy constructs each field once. A union copy duplicates the
active retained payload directly into a fresh value. For a copy or
materialization of a loan, start with one empty result, fill its selected
field and set the tag after the field is ready. A move-only arm
cannot be copied and the scalar path needs no field operations.

## 7. Text and positions
Text.Join borrows a ReadOnlySpan<Text> for both passes. The slice conversion and list part need no copy. Retain no input past the call.

There is no special copy or release policy for text or positions.
Use the plain element policy. A caught Fault directly retains its
immutable text. An error value holds that Fault, with no finalizer.
Managed pattern programs and their capture tables keep ordinary references.
Unknown keeps the source domain tag and managed value, with a separate
case for a foreign object. None of these representations owns raw storage
or requires a release to keep an object reachable.

A plain string needs no descriptor. For a retained range or growing text
keep a well-formed UTF-16 range with a start and a length. The backing
is a string for literals and unmodified CLR input or a private managed
character array with a tail reservation cursor. An empty value needs
no backing. A range copy shares its immutable content. Read with a
bounded span. No mutable span escapes construction or tail reservation.
Positions retain the same range. A whole backing string passes to a
CLR string parameter directly. A sliced or buffered range costs a new
string and a linear copy per such conversion. A synchronous span needs
neither. Plain string slicing copies a nontrivial substring and repeated
concatenation copies the prefix on every append, quadratic for a growing
loop. A private buffer and range avoid both costs while preserving
immutable views. They add a discriminator, offsets and tail reservation.

Apply part 0 Results and Language faults to text, positions and joins. Share equality with map keys and position checks.
Check the length inline, then range identity, then exact UTF-16 units. Hash equal units alike. A position retains the text and a boundary.
Compare positions only after checking their texts. Order spans by scalar, stepping back to the high surrogate at a differing low unit.
Check contents before ranges. Search spans by exact units. Use part 18 for positions in either encoding.
For offset8 validate with Offset16 at the call site, then count UTF-8 bytes on the prefix with SliceByteCount.
For at8 subtract each complete rune's byte width while advancing by its UTF-16 width. Never copy text or allocate an index.
Accept zero and exact end. Return null inside a rune or beyond the end. In `a😀b` check bytes 5, 6 and the three interior offsets.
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
An alias retains its original immutable range, including after append.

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

At Replace alone substitute the destination for the granted prefix.
For lists retain the exclusive backing, reserve geometrically if short
and append the prepared range once. A new list with only a leading
spread reserves the final count including extra. Preserve Install, its
tag and its failure suffix.

For text, check the result length before mutation. Return on an empty
suffix. Reserve a tail in the existing buffer only if the range ends
at the used frontier and the entire suffix fits. CompareExchange the
frontier from that end to the new end. A losing writer, a string, a
non-tail view or insufficient capacity requires a new geometrically
sized buffer. Copy just the prefix range once. Fill the new interval
from the prepared suffix, then publish the longer range. No reader uses
the frontier as its length. A failed writer cannot modify published
characters. A self-append reads the old interval. Charge linear total
copying along a growing chain, with an additional prefix copy per fork.

For untagged `s += piece`, the link, canGive, here for both copies and
Join, and immediate Install allow `Text.Extend(ref s,piece)`. Keep the
ordinary held value for any other work or intervening choice.

For decimal integer output through 128 bits, count digits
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

Read text parts by reference. Writers initialize the entire visible
range before exposure. Unused capacity is never readable as text.

## 8. Maps and sets

Use a Dictionary or HashSet under the proof in [Forms in C#](../lowering.md).
The following storage rules apply to the ordered and addressable form.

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
from the end, value before key. If no entry has observable cleanup, destruction emits no work. A clear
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

* Text, positions, immutable pattern data and immutable constants share
  their storage by ordinary reference. A copy has no lifetime action.
  An implicitly copyable value never gains a language end.
* For a copyable product copy each field by its closed policy. Allocate
  distinct backing for independently mutable values. Increment a counted
  shared claim only on a verified copy, never on a loan or move. Use the
  verified cleanup for a hook and preserve every ordered release in
  [part 3](03-loans-and-releases.md). Do not walk implicit storage for
  the collector. A borrowed spread of plain elements and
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

Keep the shared NumericBits words in order from most to least significant.
A scalar through 64 bits uses word2 and word3. For 128 bits, form the
upper and lower unsigned halves with shifts and bitwise unions of the
four words. Shift the upper half by 64 in UInt128 and combine with the
lower half. Interpret a signed result with an unchecked Int128 cast. Text uses literal storage, Pattern uses its
expression and flags, Absence the empty state. Keep the exact integer or IEEE bits from closed constants, including negative
zero, subnormals and special values. No spelling round trip through a host
double. `Aggregate` constructs components in order. `FilledArray`
zeroes storage and applies its ChangedElement rows in order. A
`Callable` uses the selected target, a pattern its text and flags.
Each reached module constant has one lazily initialized managed cell.
Follow the same projections as for local storage. Materializing a
nested fixed array creates independent mutable rows. Apply
sparse overrides after ending the replaced default row. A verified element
projection uses `Element` after the checked, proved or explicitly acknowledged access of [part 10](10-target-access.md). Runtime
operations with their own bounds obligations use `At`.
Share equal constant data when identity and the checked access permit it.
Never write a decimal literal that the C# compiler would fold differently
or reject before a runtime branch can be taken.

## 12. Sizes

Use the CLR's field layout and typed access. For explicit alignment
see part 10. Reject unresolved physical cycles as compiler defects.
A managed link cuts inline recursion. CLR loading also follows the
arguments of generic value fields. For `Rows { items: Value[] }` with
`Value = Leaf | Rows`, the array inside ListBlock ends the size walk,
but its closed type still needs Value. Use the shared non-null
`selected.contents.group` of the product and its directly owned container.
If they match, store the product fields behind a managed reference.
No element contributes to the container's inline size. Scalar alternatives
stay inline. Budget 256 inline places per
closed product. Count repeated fields independently. Sum all inline
arms and a tag for unions. Stop at references, loan descriptors, managed arrays
and independently backed children. Count inline arrays under §5. Compute bottom up on an explicit
stack. Cap sums above budget. A product exceeding it uses an ordinary
managed object with typed fields. Use a managed link for a large arm or
payload group to bound a union. Keep field attributes on the declared
fields. A copy of an indirectly represented value allocates independent
backing. Moving transfers the link. Placement grants no new identity.
CSHARP_LAYOUT is reserved. Emitting it requires a demonstrated limit after legal placement choices.

A list header, a loan cell and a weak handle cut layout recursion. A weak
handle does not own the payload's release. An empty local delivery set
does not exclude outside values. Use the rule in part 4.

Keep unsigned counts. A required CLR array, span or string that cannot
fit exhausts resources under part 0. Check the requested length before
narrowing, including at adapters, and use the actual array limit when
allocating. Do not convert this event into a catchable language error.
Exercise an oversized count without reading any element. Use a managed
byref only within its CLR escape scope.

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

### 128-bit integers

Use the platform value types throughout storage, generic instantiation,
calls, native signatures and results. The SDK reader and the publication
path use the same CLR identities. A boxed integer remains a number.
Require an exact round trip in its original domain for dynamic extraction.
Plain pointer elements have width and natural alignment 16. Keep the
shared exclusion of 128-bit atomic payloads and CLR attribute restrictions.

Apply the ordinary checked or wrapping arithmetic and generic integer
operations at the full width. Test all words for zero and signed minus
one before choosing direct division. A cast to a smaller integer follows
the selected overflow policy. For conversion to a float, extract the
unsigned magnitude including the signed minimum. If it needs more than
64 bits, retain its top 64 and fold all discarded nonzero bits into the
low bit. The retained precision exceeds each result precision by at
least eleven bits. Round once, ties to even, then apply the power of two
and sign. Keep the destination overflow and infinity rules.

Parse a decimal magnitude against the selected signed or unsigned limit
before multiplying by ten and adding each digit. Accept the negative
minimum without negating it in the signed domain. Keep both halves in
mixed joins. Exercise extrema, high-word division and remainder, checked
and wrapping operations, rounding across a midpoint, output and parse,
and an SDK signature with both signed and unsigned values.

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
 `Unknown.from(s).asString()` shares the same immutable range.
Store truth and numeric bits with the domain and keep a foreign object
by its managed reference. Keep inner absence
distinct from an absent wrapper. Copy or end by tag. Part 6 handles
native conversion. Part 0, Results governs every projection.

A reference payload uses actual managed fields. Apply the same product
budget to inline children. Put metadata on the actual field (§10).

### Storage at unreachable and narrowed positions

A never result has no CLR return payload. An uninhabited local or element
still needs a legal CLR storage type for its declaration. A byte supplies
that size, never a successful language value. An absent projection has no
payload. A read of its address refers to a stable zero. A verified copy
after narrowing duplicates only the selected arm. Noncopyable arms have
no duplication path, even inside a wider storage record.
