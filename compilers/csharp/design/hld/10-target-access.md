# 10. Access, attributes, CPU vectors and memory

Use the program tables and the selected names and attributes for selected contracts. Use provider metadata for the
native constructor, destination mask, multiplicity and signatures.
Ordinary accesses retain their checks. Report CSHARP_ATTRIBUTE for an incompatible C ABI or
for an erased or incompatible metadata target. Never infer a marker by spelling or file name.
The C# compiler consumes the same closed rows in every application and provider.

## 1. A single access

For `unsafe(() => values[i])` use the published Bound at that operation.
The command's `--test` option applies to all modules.
At Bound read index then original unsigned length once. Emit one guard
when `fails && (test || !acknowledged)`. Preserve the failed route
and origin even when the guard is omitted. Below rejects `i>=n` for
`xs[i]`. Through rejects `i>n` for `xs.insert(i,x)` before handoff.
For `i=n=uint.MaxValue` the latter succeeds. Growth can exhaust storage.
Never form `n+1` or use Through to justify an element access.
For an element use the raw projection with its evaluated index. A proven projection and an
explicitly unchecked one can use the same address. Neither licenses removing
another check, including those in `i` and `x`. No closure allocation, reordering
of arguments, spare read or wrapping of a whole expression in C# `unchecked`.

For `unsafe(() => a[b[i]] = c[j])` verify that the outer check alone differs
between builds. Exercise offsets in a slice, a nontrivial element replacement,
empty input in test mode, failure of the index and failure before the write.
Never execute an invalid unchecked address in a release comparison.

## 2. Declaration metadata

Route AttributePlace by its subject. Function and Method name generated
methods. Class and Record name layout types. Field names its member,
Constructor the construction entry and Parameter the selected input.
A structural alias has no distinct CLR declaration. Use the deprecation
comment below or refuse a marker that requires one.
Use member and parameter positions before layout sharing. Refuse an
unrepresentable destination at the marker site.

```ts
attr(inline);
export function square(x: float32): float32 { return x * x; }

attr(align(64));
attr(Table("users"), { name: Column("user_name") });
export class User { name: string; constructor(name: string) { this.name = name; } }
```

Dispatch on CoreMarker below. With no core marker use the library binding.
Read text as a literal and scalar from its bits.

| Requested effect | C# output and limit |
| --- | --- |
| `inline` | Emit `MethodImpl(MethodImplOptions.AggressiveInlining)` on the designated method. It requests inlining. The optimizer controls actual substitution. |
| `deprecated` | Keep shared use diagnostics. Encode supported obsolescence metadata on the exposed declaration. Use an escaped single-line comment with the subject and message for parameters, structural aliases and their members. Never attach metadata to unrelated identical layouts. |
| `align` | Prove the requested alignment at each placement and stride from CLR guarantees. Packing cannot increase base alignment. Report an unsupported request such as 64 on a managed class at the marker with the missing guarantee. Never silently weaken it. Only an existing raw-memory library placement of a reference-free type may use its provider's proven alignment. |
| `cname` | Use the requested entry point on an ABI-compatible unmanaged export stub when the output supports that export. Check collisions and calling convention. The approved form (core, A-2207, 28 December) is a separate generated C-facing file with UnmanagedCallersOnly, an explicit EntryPoint and CallConvCdecl for a selected explicit cname. No other generated file may use this attribute. Other C callback entries require individual approval and a separate provider boundary. Require a selected library function with neither program-thread demand nor executor demand, synchronous and nonfailing, taking boolean, integer or float32/64 values and returning one such value or void. A boolean crosses as a byte, nonzero for true on input and exactly zero or one on output. The managed entry continues to call the ordinary method. Publish as a NativeAOT shared library to obtain the symbol. |
| Library attribute | Use the selected metadata constructor on the actual declaration or member. A missing representation, wrong target or inaccessible type is a diagnostic. |

Place field-only metadata on the actual typed field in its managed
declaring type. Access
that field by ref. Property markers use the accessor. An inline auto-property needs a plain field
without owner storage or an address. Check every reached use before
selecting a property. Refuse conflicting destinations on one member in
either order. A constructor lowered to a method cannot satisfy a marker
that requires a CLR constructor. Apply the same destination check to a
source class represented by a struct.

Use the marker identity and the supplied ordered arguments. Keep
the argument sites and names of named constants. For
`attr(deprecated("old"))` use `[Obsolete("old")]` on the selected
declaration alone. A managed caller sees an exported wrapper, a public
record or handle, and projected properties. Preserve the same deprecation
on each exposed counterpart by closed method or type and field position.
A re-export keeps it. Equal spellings and equal structural layouts do not
transfer it. A CLR client must see the message on the selected member and
no warning on an unrelated one. Implementation hints and native symbols
belong to the implementation and the ABI stub respectively.
No target overload search. The C# reader retains the assembly
and declaring type, constructor signature, attribute destinations, multiplicity,
writable named arguments and their types. Resolve through provider references.
Use the shared typed constant arguments and emit fully qualified C# metadata,
escaping literals and disambiguating overloads with their declared types.
If the CLR mask permits a field, retain the field. For a property-only
attribute use an auto property of the same type when its uses require
only whole-value reads and writes. A property returns a value and cannot
preserve the location of a ref or a write through a subfield. Diagnose such
a use at the marker. A field needs its location if it is
lent, if a loan of it is stored or if a part of it changes. Reading the
whole value of a scalar needs none. Storage that itself requires by-reference cleanup
also needs a field. Preserve all applicable attributes on the same member.
Never instantiate an attribute during translation, load user code or match a
short name. Preserve demand through trimming for the explicitly exposed
declaration. Check type and field attributes in assembly metadata, conflicting
applications, repeated closed generic instantiations, foreign libraries,
unrepresentable placements and absence of runtime attribute calls.
Compile a client and read its method, type and property metadata.
For a property-only marker check a scalar write and read, a mutable
borrow and a conflict with a field-only marker in both orders.

## 3. CPU vectors

Select the five SIMD operations by checked runtime role. The common
library owns the arithmetic, masks and bounds proof. Use the closed
element and extent for storage. The Packed value is an inline scalar
row within the part 2 budget and immutable ReadOnlyMemory over a fresh
array above it. As a part of an element in raw memory it is an inline row
of any size, because the element lies in its bytes. It has no explicit release. Packing and returning lanes
each make an independent snapshot. A copy of a wide pack shares only
immutable data.

Use checked spans for contiguous transfers. Copy full supported blocks
with Vector128 when accelerated and the remaining lanes without padding.
Gather in index order. Zero lanes do not access either input. Preserve
all bits including floating point payloads. See libs/packages/simd/design/LLD.md.

Evaluate arguments once. Preserve masks, signedness, NaNs, negative zero,
rounding and the specified reduction order. Never fuse separate operations.
A full-width load may touch exactly the verified range. Lower a tail without
touching additional lanes. Respect alignment, aliasing and fault order.
Compare against a scalar oracle. Use only the floating differences in
HLD section 4 for language operations. Include the first and last lane, partial
tails, nonaligned starts, unavailable features, ARM64 and x64.

## 4. Explicit memory

Select native memory adapters by linked External and its closed types.
An element behind a raw address lies in its bytes. A fixed array in such an
element uses inline storage, also when a local of the same type asks for a
managed backing. A vector is written lane by lane without a header.
Initialization, bounds and transfer inside an adapter belong to its provider
contract. Follow the checked operations outside. Use part 2 for placement.
For `unfilledArray<int32,2>()` take `V2<int>` by value without
reading either payload until initialized. A public conversion must see
only initialized values. Keep ordinary owners zero-initialized.
Never read, copy, expose or destroy an uninitialized
slot as a Tsonic value. On partial failure unwind only the initialized values
in shared order. Use the requested allocation mode for payload bytes, retaining
initialized control data separately. Check count and byte multiplication before
allocation. For exhaustion or overflow use the execution assumptions.
Only declared provider failures use the ordinary failure route.

The memory package owns its explicit raw operations. Use managed array
results for ordinary lists and fixed storage. Use Memory for a retained
managed interval and Span for a call-only range. A package adapter
must never return an address to be freed by ordinary generated code. Unfilled elements stay
unreadable until initialized and any managed reference starts clear.
Check the extent before exposing a result. Use the same conversion for
all suppliers with that contract. Do not infer the adapter by name.

The storage argument for a retained generic array input is Memory<T>.
Use the inline width type for by-value inline rows. A new owned buffer
arrives as T[] and becomes the managed backing after checking the extent.
Supply ordinary typed static method groups for element copy and release
where a provider owns nontrivial elements. Never take their addresses.

The pointer package owns physical address arithmetic and any native
element operations. Use its typed handle for an explicit raw allocation.
For the checked `pointer.Pointer` layout use a readonly RawAddress<T> with
a System.IntPtr field. Keep the closed Plain element type on the CLR
handle. Without a reached pointer.address this is the complete handle.
Otherwise add the ability to pin a particular managed view. For a heap
allocation the field remains the original address and there is no view.
For a managed view the field is a signed byte displacement from its start.
The pointer.cast adapter takes the receiver by in and preserves both
parts unchanged, even at zero. It requires no pin or access. Include this
handle only when selected. The caller gains no proof for a later access.

### Plain element layout

Use the checked element type, including every fixed extent. The element
size belongs to that closed type. A CLR buffer, a separately backed record
and their administrative fields can never be the bytes of the element.
A numeric leaf has its CLR width and natural alignment. Preserve the bit
representation of small floats. A fixed array consists of its elements
at their stride. A record uses the checked field order. Round each field
offset up to its alignment and the final stride up to the largest alignment,
including any stronger supported alignment on that record. An empty product
or zero extent consumes one byte of stride to distinguish successive elements.
Use checked native-width arithmetic. For zero count do no size calculation.
A cast and identity comparison do not demand a layout.

Select each layout once per closed element. Read or write the numeric leaves.
Construct or inspect the existing CLR value using its normal record fields
and its fixed extent, including the inline and backed cases. A load always
builds independent storage. No padding contains an object or a release claim.
Do not copy the managed backing, its length or its live count into a native
block. Compute a displacement and a prefix byte count from the same stride.
Keep the source complete before a store. The caller owns the proof of
disjointness for a raw prefix transfer. An unknown physical representation
is a selection failure, never a guessed word size or a managed bit copy.

### Managed storage and allocators

For either checked pointer.address input, read or writable, bind Pin
on the original Memory<T> of the exact slice. Keep the memory including
its starting index across a collection. Acquire no pin until physical access. Do not materialize an element, promote a read loan to a write
loan or change a count. Offset changes only the signed displacement.
Preserve the source access obligation through all casts and transfers.
For example, the address of the suffix starting at 2 and an offset of
one from the suffix starting at 1 compare equal on the same array.

Select array backing from creation for fixed origins of addressed views,
following the existing shared origin edges. The element itself must be
contiguous. Lay out its Plain records and nested fixed extents inline
in checked order even above the usual size threshold. Verify the leaf
widths and each nested layout against the physical stride rules. Reject
an incompatible field representation, an unproved alignment or a
call-only external span before emission. Never synthesize a temporary
array to make a call pass.

At each physical access acquire the needed pins as scoped using locals.
For comparison and prefix copy acquire both before extracting either
address. The first pin must unwind even on failure to acquire the second.
A heap operand uses its original address. For a managed operand use the
checked sum of the current pinned address and its signed displacement.
Keep the pins through the entire operation and release in reverse order
on every exit. A zero count performs no pin or address calculation.
No physical managed address survives that scope. Preserve this rule
also at any future native call taking such a pointer. An adapter that
does not supply the full scope cannot accept that argument.
The package owns offset, extent, alignment and overlapping copy proofs.
Use a typed policy for nontrivial elements. A read duplicates each
required claim. A write duplicates before releasing the previous claim.
A prefix transfer leaves its source empty. No byte copy contains a
managed reference. Only proven reference-free storage may be native.
Ordinary shared Heap,
AllocatedList and AllocatedBox bodies own allocator identity and call order.
The default heap uses typed managed storage. Copy only the
initialized prefix on growth. Never read or check raw pointer contents on
behalf of the caller.

Preserve the base,
stride and required alignment of a pointer. Carry the allocating provider and
context with the backing through transfer and growth. Release with the same
provider, original size and alignment after element cleanup. A loan cannot
become an allocator owner. No raw managed interior address can outlive its pin.
No change to the default allocator or source ownership follows from a pointer
operation. Exercise empty blocks, alignment, failure partway through filling,
move and grow, exact allocator pairing and cleanup on failure.

## 5. Integration and evidence

Freeze the existing code revision and available results before these changes.
Keep the shared owners responsible for language rules and the reader responsible
for library metadata. Add target selection, tree items and printer support with
each shared row, plus paired handwritten cases and handbook examples. Use the
cost gate in [part 8](08-tests.md). The first round waits for all four subjects
and completion of the language and library work. Compare changed cases against that baseline.

## 6. Conditions on bodies and interface declarations

An acknowledged condition does not alter C# calls. There is no condition
check on body syntax here. For external uses see [part 6](06-libraries.md).
Only Bound uses its own acknowledgement when printing a guard.

### Fixed arrays in source providers

A source supplier uses the closed element array or a synchronous span
over the actual inline row at the managed boundary.
Pass extent information from the selected type, including zero. Check
the supplied count before adoption. Preserve mutation on an actual
loan. Use an explicit independent copy for value semantics where
required. Keep signed length checks. A raw-memory or SIMD supplier
owns any conversion from its internal representation. A retained result
requires backing for its entire checked lifetime. A temporary borrowed
buffer is insufficient. Never manufacture function pointers at a call.

## Approval boundary

Ordinary code, foreign projections under the external contract, cast and
identity stay under the zero-unsafe rule in part 8. The separate core
decision for the memory contract admits only these generated operations for
selected explicit storage uses. No handwritten implementation is admitted.

| Selected operation | Projection and proof |
| --- | --- |
| address | Only the selected managed view with a physical use admits the exact MemoryHandle.Pointer extraction of the memory contract. The platform returns void*. Scope the pin as in §4. A cast or displacement alone needs no extraction. |
| offset | Check signed displacement times stride and address addition before use. Zero preserves the original address. The explicit obligation covers one live allocation through one past its end. |
| read | Only numeric leaf loads with the CLR unmanaged constraint. The caller proves lifetime, alignment, complete initialization and no conflict. |
| write | Read the input before replacing each numeric leaf. Plain has no managed claim. Require a complete source and exclusive, live, aligned target. |
| copyPrefix | Check byte count as for allocation. Skip zero. Use NativeMemory.Copy in source to target order only under the explicit initialized, disjoint, sufficient-storage obligation. |

No operation here accepts an unpinned movable interior address. Unknown alignment
must fail selection. Arithmetic violations in a nonfailing unsafe operation
are broken caller conditions. Never wrap and access a different address.

## 7. Managed results of explicit storage bindings

Select by the checked operation and closed signature.
For memory.list use the selected list's Create(count). For memory.array
pass the closed extent to the fixed representation's Create, including
zero. CLR initialization is permitted. The promise to initialize every
element before observation still belongs to the caller. Neither form
requests the raw unit.

A view or edit from a pointer is an ordinary selected source or native
call. Preserve the pointer-rooted grant from the memory contract, including owner,
offset and access through the last use. For a managed origin retain the original Memory<T> with its byte displacement through casts. Check the start and count against that memory and slice the original range. Use no pointer after the pin ends. A read leaves the prefix
unchanged. An edit requires exclusive access. Check displacement, count,
stride and end before exposing the range. A zero length needs no
dereference. Keep the origin alive across a cast and offset. A provider
must supply a correctly bounded range or be refused at its use. Never
copy the elements to satisfy this contract.

Allocation and disposal are ordinary linked operations. Verify the
declared alignment, product of count and stride, empty sentinel,
original allocator and one release after all element ends. A view
cannot free its owner. A call-local heap view uses the provider span.
Only a range live across suspension borrows through a private MemoryManager<T>.
It keeps the checked address and extent, exposes only the granted access and
never frees the block. During construction count native invocations by adapter.
Discount each call-local use once. A raw View or Edit with any remaining
use sets retainedRange before the raw storage is printed. Read the count
directly, without inspecting finished methods. Its private manager pins
through the original owner at the checked
byte displacement, releases that handle on failure or unpin, and owns no
heap allocation. A managed view uses a slice of the retained memory.
Check the byte interval in native width against the original memory before
narrowing an element index or count. Empty views read no element. For an
aligned view of the original type, slice in elements. For a changed type,
cast the smallest covering source window and slice in destination elements
when the displacement within the first source element is a whole number of
destination elements, otherwise slice the window in bytes before casting.
A covering cast or intermediate byte span longer than int.MaxValue throws
OverflowException, as in `RawStorage.Project<byte>(RawStorage.Keep<long>(new long[268435456]), 0, int.MaxValue)`
where the last source element is required and the cast needs 2147483648 bytes.
Never save a physical address into movable storage.

Pin the isolated bridge forms before emission. Each generic bridge has one
unmanaged T and calls one inspected method with T. Convert only the address
between nint and T*. Pass the count unchanged. Validate result, parameter
order and unique call number. Keep all allocation and release in the provider.

### Ordinary forms in the same selection

Apply part 1a to an owned optional numeric payload read directly through
its proved arm as well as through a loan. Only accept the exact payload
projection in an otherwise compatible nullable component. A read argument
can omit a single-use temporary grant when shared nesting permits the
substitution and wholeBacking identifies the original owned slot of the
delivered type. Supply its actual location for a descriptor and its value
for a nullable call. Never infer a union owner from a widened payload.
A proved owned arm already uses its field directly with no second tag
test. Even stableArm cannot justify caching its mutable contents.
Use the routine name resolver also for callable literals, boxing and
local capture helpers. Keep explicit names where an import is hidden.

### Packed value classes

The shared compiler admits packing only on a Plain value class. A record
has no packing identity. Read the placement by the closed TypeId with
`program.packed(type)`. A missing placement on a reached packed class
is an error. Never replay the cap calculation in the writer. The layout
belongs to every use of that class, including a nested field, a closed
generic application and an array element.

Emit one managed value struct with explicit layout. Use the checked
size including tail padding and the checked alignment. Assign FieldOffset
by logical field identity, taking the offset from the placement. Preserve
the physical sequence supplied by the planner. Do not place a generated
owner, tag, padding field with observable state, auto-property or managed
array reference in those bytes. A fixed array requires inline storage.
Keep the enclosing alignment independent of the cap. When the CLR would
give weaker aggregate alignment, use an overlapping private scalar at
zero only to supply alignment. It has no logical field and is never read
or written. Refuse an unrepresentable placement at its source before
printing, including a size or offset outside CLR limits, an unsupported
base alignment or an incompatible nested representation.

Read and store a field by value even at an odd offset. Form a loan only
where the shared projection proof covers that actual base, displacement
and any varying stride. Keep the original address for a permitted loan.
No temporary stands in for a field. Field initializers, calls, moves
and finalization retain their checked order. Padding has no semantic
value. Plain pointer operations use the same offsets, stride and alignment
as the managed struct. Move the complete unmanaged packed value at its
proven base instead of forming an aligned pointer to an unaligned leaf.
Test an odd uint32 field at cap one, a second cap, outer alignment with
tail padding, array strides and a permitted loan of an aligned field.

## Metadata and access cases

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| Comparison.Below | `xs[i]` | Bound.comparison | `i<n` |
| Comparison.Through | `xs.insert(i,v)` | Bound.comparison | `i<=n` |
| AttributePlace.Function | `function f() {}` | Attribute subject and site | Attach metadata to the declared function. |
| AttributePlace.Class | `class X {}` | Attribute subject and site | Attach to the named CLR type. |
| AttributePlace.Record | `type P = { x: int32 }` | Attribute subject and site | Use the shared structural declaration only for compatible metadata. |
| AttributePlace.Method | `f(): void {}` | Attribute subject and site | Attach to the selected method, including its receiver rules. |
| AttributePlace.Field | `x: int32` | Attribute subject and site | Attach to a unique field. Diagnose an ambiguous structural field. |
| AttributePlace.Constructor | `constructor() {}` | Attribute subject and site | Use the constructor subject, never its call site. |
| AttributePlace.Parameter | `x: int32` | Attribute subject and site | Keep the declared parameter index. |
| CoreMarker.inline | `f()` | Resolved marker and arguments | Use the selected MethodImpl hint on a compatible method. |
| CoreMarker.align | `new X()` | Resolved marker and arguments | Accept only established placement alignment. Report unsupported managed alignment at the marker. |
| CoreMarker.cname | `export function f() {}` | Resolved marker and arguments | Require the selected synchronous nonfailing scalar bridge and a separately approved callback boundary. Otherwise report CSHARP_ATTRIBUTE. |
| CoreMarker.deprecated | `old()` | Resolved marker and arguments | Emit Obsolete where CLR permits, or the specified source notice. |
