# 2. Values

[Part 1a](01a-managed-forms.md) covers representations with shorter lifetimes.

Use managed memory throughout. Part 3 specifies retained locations.
Only the checked program grants ownership and release rights.

## 1. Files

Layout determines size, shape, indirection, unions and views. The modules in src/emit/types turn these decisions into declarations. Constants use emit/values/constant.

| Folder | Files |
| --- | --- |
| `runtime/storage/` | `Capacity.cs` checks sizes. `Loan.cs` represents managed locations. `Handles.cs` implements public leases. |
| `runtime/collections/` | `Arrays.cs`, `ManagedArrays.cs`, `Fixed.cs`, `List.cs`, `Items.cs`, `Slice.cs` and `TextArrays.cs` own element storage. |
| `runtime/text/` | `Text.cs` owns text storage, `Format.cs` interpolation, `Boundary.cs` conversions and `Message.cs` failure text. |
| `runtime/numbers/` | `Number.cs` implements numeric edges, `SmallFloat.cs` half formats, `NumberText.cs` numeric parts and `Scalar.cs` scalar conversions. |

## 2. The form of each type

Reserve each demanded closed TypeId before its dependencies. Use only the writer interface
selection.facts.contents for inline edges. Choose indirection before size, offsets,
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

Use [part 11](11-machine.md) for closed Block, UnsafeCell and Word
carriers. An enclosing class keeps its own layout. The seven library
families are Array, List, Slice, Task, Sequence, AsyncSequence and Error.
Parts 5 and 5a give the task and cursor conventions.

An absent category selects an ordinary declared layout. Value selects native value
storage, Owner a transferred resource and Handle a retained CLR identity.
Use form.external for the provider. Verify its public fields at their
declarations. Private fields are internal. Keep frozen and restricted separate.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Primitive.Int8 | `x:int8` | `sbyte x` | exact width | — | signed byte |
| Primitive.Int16 | `x:int16` | `short x` | exact width | — | signed 16 |
| Primitive.Int32 | `x:int32` | `int x` | exact width | — | signed 32 |
| Primitive.Int64 | `x:int64` | `long x` | exact width | — | signed 64 |
| Primitive.UInt8 | `x:uint8` | `byte x` | exact width | — | unsigned byte |
| Primitive.UInt16 | `x:uint16` | `ushort x` | exact width | — | unsigned 16 |
| Primitive.UInt32 | `x:uint32` | `uint x` | exact width | — | unsigned 32 |
| Primitive.UInt64 | `x:uint64` | `ulong x` | exact width | — | unsigned 64 |
| Primitive.Float16 | `x:float16` | `Half x` | binary16 | — | .NET type |
| Primitive.BFloat16 | `x:bfloat16` | `BFloat16 x` | bfloat16 | typed ushort payload | Half has different exponent, e.g. `1e30` |
| Primitive.Float32 | `x:float32` | `float x` | binary32 | — | .NET type |
| Primitive.Float64 | `x:float64` | `double x` | binary64 | — | .NET type |
| Primitive.Boolean | `x:boolean` | `bool x` | Primitive.Boolean | — | true or false |
| Primitive.String | `s+="x"` | `string s` | no lent range, repeated append or retained interior | `Text` over string or private buffer | `s+=x` on a growing chain needs geometric growth. A lent range shares backing. |
| Library.Array | `a:int32[3]` | `V3<int> a=default` with InlineArray(3) | 1–256 places and no escaping projection | managed array for a large, recursive or retained row. Clone on independent copy | `b=a` followed by `b[0]=1` must leave a alone on copy |
| Library.List | `a:Row[]` | `Row[] a` | no length or capacity operation in its storage group. Element writes are fine. | `List<Row>` for growth with value access. Otherwise array and count. | `a[i].points++` on a List indexer fails for a struct. List has no safe span projection under the safety rules. |
| Library.Slice | `a.slice(i,j)` | `ReadOnlySpan<int>` | local range | `ReadOnlyMemory<int>` or typed owner and limits | `await f()` between bind and use cannot retain a span |
| Library.Task | `await later(n)` | `Task<int>` | matching start, consumption and failure | typed job with start, wait and close | a dropped task with a checked close cannot be abandoned to GC |
| Library.Sequence | `yield n` | `IEnumerable<int>` | matching iteration and disposal | single-use cursor | `break` must close a producer exactly once |
| Library.AsyncSequence | `yield await f()` | `IAsyncEnumerable<int>` | matching async iteration | async cursor | early return must await a failing close |
| Library.Error | `throw new Error("x")` | exception | checked throw | typed failure with site and suppressed failures | `throw e` followed by failing finish needs the specified winner |
| Primitive.Never | `fail():never` | `throw e` | no continuation | unreachable terminator if required | C# return analysis after `fail()` |
| Primitive.Absence | `null` | `null` | nullable arm | empty tag | distinguish two specified absence alternatives |
| Primitive.Void | `f():void` | `void` | no result | unit only in a generic carrier | `Task<void>` has no CLR type argument void |
| StaticValue | `a:int32[3]` | `3` | static argument domain and bits | — | no runtime object |
| Function | `n=>total+=n` | `Action<int>` | ordinary capture | typed environment and delegate | a kept `mut` input needs a managed place, a CLR ref cannot be captured |
| Union | `int32 &#124; null` | `int?` | exact nullable | tag and separate typed fields for general sums | `Row &#124; Ticket` requires arm identity. Use indirection on recursive edges. |
| Record | `type Row={points:int32}` | `struct Row` | value layout | typed holder for recursive edge | a struct cannot directly contain itself |
| Class | `new Ticket(n)` | `class Ticket` for identity, struct for value | ClassForm.reference | typed holder where value recursion requires it | recursive storage and independent copy need separate decisions |
| InterfaceType | `x:Shape` | `Shape` | reference receiver | typed dispatch carrier | boxing a mutable struct on each call loses `x.move()` updates |
| Primitive.Int128 | `n:int128` | `Int128 n` | signed | — | exact bits |
| Primitive.UInt128 | `n:uint128` | `UInt128 n` | unsigned | — | exact bits |
| Primitive.Char | `c:char` | `uint c` | Unicode scalar | — | no surrogate or lone UTF-16 unit |

### Operand placement

Use [local forms](01a-managed-forms.md). An explicit declaration,
a saved observation and a retained alias have distinct semantics.
Map each to its native home before projecting cleanup. A C# expression
can consume a nested child only at its actual observation point.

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
  `let b=a.clone(); edit(b.n)` use a distinct b, copying reference fields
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
  terminal platform resource failures under the checked program.

Give each closed record and class its declared fields, including private
ones. Use the constructor receiver and complete construction proof
of the storage facts. Group only a proven run, in store order. Otherwise
emit each operation. Preserve the identity allocation and partial ends.
For `{b:f(),a:g()}` write `B=F()` before `A=G()` even in layout A,B.
Indirect storage gives a value record no identity.

## 4. Absence and unions

Reserve zero for absence where present. Preserve every valid value including zero,
an empty string and an empty sequence. Collapse one closed arm to its
type. Select T? for a simple optional scalar before constructing expressions.
Read HasValue and only the proven payload. Require support across the connected
representation, including calls and storage. A mutable arm location or a
non-nullable generic constraint can require a tag and separate typed fields.
For general sums use one tag per closed alternative, no overlapping fields and
§12 for size. A union and the same union with null have one struct, because the tag of
null is zero in both. Types.withoutAbsence names it. Adding null and removing it after a test
are the same value, and the two types have one placement even if only one is in a cycle.
Absence has no payload. Its unit reads as zero or a shared readonly
zero for a loan. Project only the active arm.

Use the C# 15 non-boxing pattern for disjoint CLR arms when conversions
are unambiguous and every payload permits unrestricted value access.
Exclude subtyping, collisions after CLR mapping, loans, mutable backing
and any owner with an end. Emit `[Union]`, `IUnion`, typed constructors,
`HasValue`, `TryGetValue(out T)` and `Value`. The writer uses typed
patterns for by-value matches and never calls the boxing `Value` getter.
Zero has no value and no successful extraction. Accept zero as a real
null only for a selected absence arm. Reject an invalid default at
a non-null public boundary. Keep tag and field access for loans,
in-place changes and cleanup. The short `union` declaration is eligible
only for entirely reference-valued arms with no addressable payload.
The simple optional still takes priority.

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

Keep CLR byrefs out of frames. Only a loan supplied exclusively by complete unions can name a whole union location. An owned Widen has its own storage.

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
  for the width. A row that takes its inline form because an address
  reaches its element bytes has the struct of its width too, also above
  the budget. Use the same closed form for parameters, results,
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
  Initialize a dense plain inline row from one collection expression when
  each selected installation arrives immediately with no guard, check,
  saved input, intervening statement or outstanding duty. Evaluate every
  element once from left to right. The fixed runtime copies a scoped
  read-only span to the checked extent of the result. An element that
  needs statements keeps its position after all preceding installations.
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

An array literal without items for a backed class or record still creates
its own backing object. The default value of such a type has no object and
represents only a place that holds nothing.

### How storage is selected

Use `Binding.storage.list` for the supplied whole-list decision.
Null keeps the standard counted array. For a private form with passive
elements use the following order.

1. When neither `lengthChange` nor `capacity` nor `removal` is required,
   use a CLR array, including `Array.Empty<T>()` for an empty owner.
2. With growth, removal or capacity demand, `List<T>` is legal only
   without `readProjection`, `changeProjection`, `readInput`, address
   requirements, retained ranges or `requiresBacking`. It cannot provide
   a stable element location or a span by ordinary CLR operations.
3. Otherwise use managed backing and count. Keep the selected element
   policy for copies and ends. Never use CollectionsMarshal or duplicate
   a list to manufacture an alias.

Select the same ABI at declaration, call, assignment and return. A
closed specialization may differ from a different closed instance.
Always use the fixed extent rule above for `T[N]`. Replacing one
element does not require growing its storage.

## 6. Lists and slices

At a pointer view, use the published support, retention, escape and
backing facts on the binding and its uses. Use CLR spans for call-local
contiguous storage. A retained heap view uses the private manager in
part 10. A managed origin keeps its actual memory and evaluated range.
The writer never propagates storage needs between bindings. A read
grant stays read-only.

Use the chosen layout uniformly across the selected ABI.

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
For a move-only class or record use one closed `CompilerServices.Rn` per payload
identity used by the selected storage. Its `End` runs the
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

* Counts of lists are `uint32`. Check proposed count and
  allocation size in wider arithmetic before growth. Never truncate a
  count. Exceeding the representable count exhausts storage and ends the program.
* The growable addressable form of `T[]` has a managed array and an unsigned count. Check arithmetic
  before reserving capacity. A dense literal supplies a target-typed
  collection expression to the block. Initialized zero-length storage
  can share the CLR empty array. Its count is zero and the first write
  requires independent capacity. Keep default and ended blocks unallocated.
  For bulk append and resize allocate the exact first requirement.
  On subsequent growth use the same geometric rule for both, accounting
  for the complete requested extent. An explicit reserve still requests
  only its checked capacity. Move the live prefix without a hook or added
  claim. Initialize before publishing count.
  A verified resize cannot invalidate a live element loan. Keep unused
  slots clear of stale references. Clear retains capacity. Shrink from
  the end. For growth by resize copy the seed independently per slot.
  `add`, `insert` and `append` consume inputs in checked order.
  Use `extra` from Append or AppendOwned. For `[...xs,f(),g()]`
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
  For `xs.slice(i,j)` check order before the upper bound, as in the checked program,
  Part or PartToChange. Add the offset only after the checks. `Split` admits the count and creates two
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

## 7. Text and scalar values

For Join, prepare the parts in order. Keep the checked kind even for a
folded literal. A `char` writes one Unicode scalar into the inline part
buffer as one or two UTF-16 units. A `uint32` writes decimal digits. Borrow their ranges through the
length and fill passes. A caught Fault retains its immutable range.
Scalar traversal produces one validated `char` per Unicode scalar.

A plain string needs no descriptor. For a retained range or growing text
keep a well-formed UTF-16 range with a start and a length. The backing
is a string for literals and unmodified CLR input or a private managed
character array with a tail reservation cursor. An empty value needs
no backing. A range copy shares its immutable content. Read with a
bounded span. No mutable span escapes construction or tail reservation.
A whole backing string passes to a
CLR string parameter directly. A sliced or buffered range costs a new
string and a linear copy per such conversion. A synchronous span needs
neither. Plain string slicing copies a nontrivial substring and repeated
concatenation copies the prefix on every append, quadratic for a growing
loop. A private buffer and range avoid both costs while preserving
immutable views. They add a discriminator, offsets and tail reservation.

Write comparisons as ordinary operators, for example `code == "SYN03"`
or `first != second`. Keep `Text.Literal("message")` for construction.
A native string may contain an unpaired surrogate. Only the comparison
accepts it directly. Compare its units without admitting the string as
a Tsonic value. Null and malformed strings cannot equal any well-formed
text. Retain checked import at the native boundary.

Compare text for equality by length, range identity and finally exact
UTF-16 units. Keep a saved range unchanged after its source is replaced.
Use ordinary library bodies for operations expressed by source calls.
Format from the original bits. Use shortest round-trip digits with the
tie and notation rules of Join of a float. Write to the measured span.

### Text and list replacement

Use `Event.giveTo` at the selected acquisition. Growth requires an
exact match to the executing store. For a conditional expression test
the grant on the executed arm only. Preserve the original prefix through
all potentially failing suffix evaluations, ownership changes, checks
and required reentry. No grant means ordinary independent construction
and replacement. A grant permits a physical optimization only when
the CLR representation can keep all observable operations unchanged.

For a list prepare the appended values first. Check the final count
without overflow. At commitment use existing exclusive capacity or
reserve geometrically and copy the live prefix once. Preserve the
specified acquisition, copy, cleanup and install actions even when
the backing remains the same. No mutation of an aliased old value.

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

For a permitted text extension use `Text.Extend(ref s,piece)` at the
matching installation only after the suffix succeeds. Keep a separate
prepared range whenever another action can observe the old value.

A store that reads its own old value uses the grant as follows. For
`s = s + part` and `s += part` copy the range of the old text into a
local, join the remaining parts once and call `Text.Extend(ref t, rest)`.
The place keeps the old range until the replacement, so a failing part
leaves it unchanged. For `xs = [...xs, a]` with one whole leading spread,
no element duty and a replacement that ends nothing, prepare only `[a]`
and append it to the list in its place at the installation. A CLR array
form or an unlike type constructs an independent list.

For decimal integer output through 128 bits, count digits
including any sign and write directly to the final span with invariant
TryFormat. Mixed joins carry integer bits and sign until that write.
For one integer among text inputs compute the decimal width and
total length once. Write the digits between the text ranges in the chosen
buffer, consuming each claim in input order. A single text transfers
directly. Use Text.Single for one formatted value. General joins retain
the ordered part list.

Read text parts by reference. Writers initialize the entire visible
range before exposure. Unused capacity is never readable as text.

## 8. Package layouts

Compute each class layout from its field and ownership rows. Two classes
with the same name from different packages can have entirely different
receive, copy and end behavior. An ordinary declared field can contain a
carrier. Only its closed type and selected instructions determine storage.

## 9. Element obligations

A position in managed storage may hold an owner, a borrowed location or
a plain value. Determine the duties from the closed type and the verified
part list. Apply [part 3](03-loans-and-releases.md) when shrinking or
emptying storage and [part 11](11-machine.md) for unfilled slots.

## 10. Copies

* Use `Copy` for representation duplication. Share immutable text ranges.
  For a product copy each field in layout order. Give independently
  mutable components separate backing. A read loan keeps its original
  backing, access and origins. Preserve the selected union arm.
* A hook or made structural copy uses an ordinary closed call under
  [part 4](04-functions.md#3-instances). Its checked body owns partial
  cleanup if a component call fails. The target never synthesizes a hook.
* A borrowed spread of plain elements and
a transferred range use `Span.CopyTo` in windows within the signed limit.
Retain borrowed elements with owners individually. Moving the sole source
into a fresh empty destination transfers its allocation. Destructuring
clears detached ranges before ending the source.

### Read-only projections and empty owners

Use `Use.access`, `place`, `support`, `observe` and `save`. Neither a
temporary nor the absence of a physical release permits replacing an
observed copy with a delayed read. For `const n=x.n; edit(x); use(n)`
emit a local n before editing x and use that value afterward.
A copied input of a call with `Use.sourceUnchanged` and a read passing
mode is lent as `in`: shared proves that the source stays as it is
through the other inputs and the call. For a formal already lowered as a
native read, pass the original unsaved operand directly. Keep any
explicit save and its cleanup. Only changing a value parameter into a
read requires `readOnlyInput`. Without the proof the copy stays.

Elide a copy only at the authorized observation. An owning call consumes its prepared owner even when it delegates directly to a reader.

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
lower half. Interpret a signed result with an unchecked Int128 cast. Text uses
literal storage. Absence has the empty state. Preserve negative
zero, subnormals and special values. No spelling round trip through a host
double. `Aggregate` constructs components in order. `FilledArray`
zeroes storage and applies its ChangedElement rows in order. A
`Callable` uses the selected target. Emit expanded literals as their ordinary data.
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
arguments of generic value fields. In `Node { parent: Key<Node> | null }`,
the unnamed optional and its payload still appear in the loading
path. Follow all closed physical layouts regardless of whether they
have an authored name. Emit the cyclic application as its own concrete
type. Other applications may still share a generic declaration.

For `Rows { items: Value[] }` with
`Value = Leaf | Rows`, the array inside ListBlock ends the size walk,
but its closed type still needs Value. Use the shared non-null
`selection.facts.contents.group` of the product and its directly owned container.
If they match, store the product fields behind a managed reference.
No element contributes to the container's inline size. Scalar alternatives
stay inline. Budget 256 inline places per
closed product. Count repeated fields independently. Sum all inline
arms and a tag for unions. Stop at references, loan descriptors, managed arrays
and independently backed children. Count inline arrays under §5. Compute bottom up on an explicit
stack. Cap sums above budget. A product exceeding it uses an ordinary
managed object with typed fields. For a union placed behind a managed
link, allocate only the active arm. Each alternative has its own typed
field behind a common typed base. A projection returns a reference to
that field without allocation or boxing. Tag zero has no backing.
Inline unions retain their typed payload fields without allocation.
Keep field attributes on the declared fields. A copy of an indirectly
represented value allocates independent backing for the selected value
once. Moving transfers the link. Placement grants no new identity.
CSHARP_LAYOUT is reserved. Emitting it requires a demonstrated limit after legal placement choices.

A list header and a loan cell cut layout recursion. An empty local delivery set
does not exclude outside values. Use the rule in part 4.

Keep unsigned counts. A required CLR array, span or string that cannot
fit exhausts resources under the checked program. Check the requested length before
narrowing, including at adapters, and use the actual array limit when
allocating. Do not convert this event into a catchable language error.
Exercise an oversized count without reading any element. Use a managed
byref only within its CLR escape scope.

## 13. Tests

[Part 8](08-tests.md#2-groups) covers conversions, text, storage and carriers. Its [cost checks](08-tests.md#6-cost) include replacement and growth.

## Target access

Use [part 10](10-target-access.md) for Bound. The guard and projection
may share a CLR instruction only when it preserves the same fault text,
origin, recovery, timing and cost. Never catch an error from the index
expression, callback or right side as a bounds failure.

## Numbers and conversions

[Part 2a](02a-numbers.md) owns the operators, casts and emitted-source cases.

## Managed storage

For list construction and growth, fill only the added range. The exact
`PlainItems<T>` policy permits Span.Fill in windows of at most Int32.MaxValue
elements. Other policies copy each seed in order, even if release is empty.
Shrink in reverse order. Export managed lists by reading each live Element(i).Value once.
Test a repeated object across import, export and release. Reserve a permanent
cell for each selected lent constant before printing. Read the checked constant
arm, including filled arrays. Do not match by text or representation.

### Storage at unreachable and narrowed positions

A never result has no CLR return payload. An uninhabited local or element
still needs a legal CLR storage type for its declaration. A byte supplies
that size, never a successful language value. An absent projection has no
payload. A read of its address refers to a stable zero. A verified copy
after narrowing duplicates only the selected arm. Noncopyable arms have
no duplication path, even inside a wider storage record.

## Layouts, copies and constants in emitted source

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| Projection | `see(p.x)` | Selected location and access | Preserve the original backing and conversions. |
| Construction | `const p = { x: a, y: b }` | Construct.parts | Use a CLR initializer only when its ordered acquisitions agree. |
| Growth | `s = s + t` | Event.giveTo | Require this store and runtime tail availability. |
| Growth in an arm | `s = ok ? s + a : s + b` | Conditional child and grant | Evaluate only the chosen append. |

| ScalarConstant | `const n: int32 = 1` | Domain and bits | Write the typed literal directly. Use BitConverter for nonliteral bits. |
| TextConstant | `const s = "é"` | Exact text | Escape a CLR string literal without changing its units. |
| AbsentConstant | `const x: A \| null = null` | Typed absence | Write null or the typed zero tag. |
| AggregateConstant | `const a = [1, 2]` | Ordered components | Construct fields or elements in checked order. |
| FilledConstant | `const a = new uint8[16]()` | Extent, zeros and changed positions | Allocate the zero array, then apply changed positions in order. |
| CallableConstant | `const f = twice` | Selected instance or external | Use a method group for the selected supplier. |
| Category.Value | `hostPoint()` | External ClassForm | Use the selected value layout and independent copy policy. |
| Category.Owner | `open()` | External ClassForm | Keep a single transferred resource and its checked terminal action. A struct stays inline in ForeignValue. |
| Category.Handle | `window()` | External ClassForm | Keep the actual CLR object reference. |
| Layout.ClassLayout | `new X()` | Program layout by closed type | Use the ordered fields and ClassForm identity. |
| Layout.InterfaceLayout | `r.read()` | Program layout by closed type | Use the requirement slots of the selected deliveries. |
| Layout.RecordLayout | `p.x` | Program layout by closed type | Use the closed structural layout in field order. |
| PartPath.FieldPart | `p.x` | TypeContents edge and selection | Follow the selected layout field. |
| PartPath.ArmPart | `is<A>(v)` | TypeContents edge and selection | Select the checked arm edge. |
| PartPath.ArgumentPart | `xs[0]` | TypeContents edge and selection | Follow the selected type argument, including container elements. |
| PartPath.DeliveryPart | `r.f()` | TypeContents edge and selection | Follow the selected interface delivery. |
| PartPath.InputPart | `f(x)` | TypeContents edge and selection | Use the indicated formal input edge. |
| PartPath.ResultPart | `return x` | TypeContents edge and selection | Use the checked result edge. |
| PartPath.ImplementationPart | `const r: Reader = x` | TypeContents edge and selection | Follow the implementing class of that delivery. |
| PartPath.CapturePart | `() => x` | TypeContents edge and selection | Select the closure field in capture order. |
| ClassForm.reference | `@reference class X {}` | Reference identity | Use a CLR class with object identity. |
| ClassForm.ordinary | `class X {}` | Ordinary layout | Use value semantics. Introduce a holder only for recursion or required size. |
