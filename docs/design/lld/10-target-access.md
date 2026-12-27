# 10. Access, attributes, CPU vectors and memory

Use part 0, Components of the program tables and part 24, Names and
attributes for selected contracts. Use provider metadata for the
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
| `align` | Check the required power of two, stride, offsets and every placement. Use matching aligned allocation and free for native backing. Allocate reference payloads with AlignedAlloc, rounding the allocation size to its requested alignment, and pair every Owner with AlignedFree. Inline products require proof from a sequential field's natural alignment or an independently aligned backing. Insert a private alignment field when the existing fields underalign a value by up to eight-byte alignment. For stronger requests give each value its own aligned payload and pair Object with FreeObject, including copies and empty values. Packing alone cannot guarantee alignment. Refuse placements without a proof. |
| `cname` | Use the requested entry point on an ABI-compatible unmanaged export stub when the output supports that export. Check collisions and calling convention. Emit a separate UnmanagedCallersOnly entry using the C calling convention. Require a selected library function, synchronous and nonfailing, taking boolean, integer or float32/64 values and returning one such value or void. A boolean crosses as a byte, nonzero for true on input and exactly zero or one on output. The managed entry continues to call the ordinary method. Publish as a NativeAOT shared library to obtain the symbol. |
| Library attribute | Use the selected metadata constructor on the actual declaration or member. A missing representation, wrong target or inaccessible type is a diagnostic. |

On separately backed products and reference payloads place field-only
metadata on the actual field in the nested cell at its offset. Access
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
a use at the marker. Storage that itself requires by-reference cleanup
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

The C# native files of `@tsonic/simd`, `@tsonic/memory` and
`@tsonic/pointers` belong to their packages in libs. Install the declarations,
rules and native project as one unit.
Use the provider id, closed application and static lane argument. Select a fixed
`System.Runtime.Intrinsics` representation when width, lane order and operation
match. Keep a stable layout across machines. A machine-dependent width cannot
be a public layout. For wider shapes compose fixed pieces or individual lanes
if the shared operation admits an exact implementation. Special instructions
require the corresponding provider and the specified feature contract.

The provider in `libs/simd` stores each closed Packed value
in a generated inline array of the scalar type. The CLR type parameter
supplies the storage layout. The constructor and each instance call take
the unsigned width as their final argument. Zero lanes have an empty
marker and perform no accesses. Widths above 4096 bytes use nint for the provider storage
argument and one native immutable block with an atomic count preceding
the contiguous lane bytes. Read, store and arithmetic operate on the lane
region. A copy adds a claim. A physical end drops it and the last frees
the block. Use the physical element policy below for a pointer to a vector. Keep counted descriptors out of untyped byte copies.
Instruction selection belongs to the SIMD package in libs/simd/docs/design.md.
Use the same ABI for direct Vector128, Vector256 and Vector512 arithmetic
on matching inline shapes, multiple blocks, scalar tails and scalar fallback.
Preserve the source arithmetic of Half and Bfloat16, including conversion
order and saturation bounds for integer arithmetic.
Check the special lane conversions against the already converted argument.

Evaluate arguments once. Preserve masks, signedness, NaNs, negative zero,
rounding and the specified reduction order. Never fuse separate operations.
A full-width load may touch exactly the verified range. Lower a tail without
touching additional lanes. Respect alignment, aliasing and fault order.
Compare against a scalar oracle. Use only the floating differences in
HLD section 4 for language operations. Include the first and last lane, partial
tails, nonaligned starts, unavailable features, ARM64 and x64.

## 4. Explicit memory

Select native memory adapters by linked External and its closed types.
Initialization, bounds and transfer inside an adapter belong to its provider
contract. Follow the checked operations outside. Use part 2 for placement.
For `unfilledArray<int32,2>()` take `V2<int>` by value without
reading either payload until initialized. A public conversion must see
only initialized values. Keep ordinary owners zero-initialized.
Never read, copy, expose or destroy an uninitialized
slot as a Tsonic value. On partial failure unwind only the initialized values
in shared order. Use the requested allocation mode for payload bytes, retaining
initialized control data separately. Check count and byte multiplication before
allocation. For exhaustion or overflow use part 0, Level and assumptions.
Only declared provider failures use the ordinary failure route.

Use the C# project and declarations in `libs/memory`. A local generic supplier takes closed unmanaged types as CLR
type arguments and unsigned static counts as trailing uint arguments.
For a generic owned plain list using native storage, transfer a by-value
`(nint,uint)` allocated by NativeMemory. Check address and count without
reading elements. The list frees storage with NativeMemory.Free.
Use Fixed arrays below for every native fixed result.
No package or function name selects
the adapter. For separately backed elements a supplier must initialize every
physical descriptor to zero before adoption, even when no source value has
been written. AdoptZeroed checks the release policy and the ordinary extent
and address checks. Zero descriptors have no claim. Unfilled storage remains private to the adapter until initialized.

Use the C# project and declarations in `libs/pointers`. Its copyable handle is the supplier's closed nested value type.
Pass the receiver first to the adapter and call the instance directly.
Generic slice parameters and results carry `(nint, uint)` by value.
A range carries only the loan. The generated adapter obtains the original
native address and length without a copy, pin or signed narrowing.
Offsets use the pointed-to element stride. A handle factory returning a
generic file handle over a separately backed element takes two trailing
managed function pointers, StoredItems<T>.Copy and StoredItems<T>.End.
An offset preserves both. Use the same physical representation for the
slice and heap. A read duplicates the claim. A write duplicates before
ending the old claim, so a write from the same slot is valid. A fixed
array used as the handle element crosses directly as its descriptor,
including its inline bytes when present. The adapter
still ends owned inputs. Prefix copies duplicate each initialized claim,
and freeing the old block ends each claim including stale slots beyond
the logical count. These are physical operations on Plain values and
cannot run user cleanup. Heap descriptor slots start at zero. A flat
element still uses native byte copies with neither callback. The ordinary shared Heap,
AllocatedList and AllocatedBox bodies own allocator identity and call order.
The native heap allocates and frees through NativeMemory. Copy only the
initialized prefix on growth. Never read or check raw pointer contents on
behalf of the caller.

Use typed unmanaged access where the layout permits it. Preserve the base,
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

Use one native result convention for every source supplier, by value in
the closed carrier of part 2. For `pair():int32[2]` take `V2<int>`.
Use Vn<T> through 4096 bytes including V0<T>. The wide carrier transfers
`(nint,uint)` with checked extent and address. Adopt without reading
elements. A wide input lends that range. No CLR array import. A generic
method takes one unmanaged storage type parameter per occurrence, inputs then
result. Do not deduplicate. Substituting uint32 for T can make two
otherwise distinct occurrences identical and cannot change CLR arity.
Append these parameters after ordinary CLR type arguments. Count values
remain trailing arguments. A slice has no storage type argument.

This includes Packed.lanes<R>(), Packed.less<Mask>() and Packed.choose<Mask,R>().
Constructors take no method type parameters. Use enclosing Storage for
an inline input and the (nint,uint) overload for a wide input. Wide
Packed storage stays nint. Select by closed argument type.
