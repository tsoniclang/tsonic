# 10. Access, attributes, CPU vectors and memory

Shared sources under `spec/current/lld/target-access/` are
[27-attributes.md](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/27-attributes.md), [28-access.md](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md), [29-simd.md](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md) and [30-memory.md](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md).

The C# backend is under development. It consumes the shared Core and
reader contracts. Ordinary accesses retain their checks. Report CSHARP_ATTRIBUTE for an incompatible C ABI or
for an erased or incompatible metadata target. Never infer a marker by spelling or file name.
The C# compiler consumes the same closed rows in every application and provider.

## 1. A single access

`unsafe(() => values[i])` and `unsafe(() => values[i] = x)` apply only to the
designated list, fixed array or slice access. For a test build
the shared compiler retains its check. In an ordinary build consume the checked
access plan. Pass `--test` on check and build through `Request.test` and `Plan.test` for the entire program. At the Core bound site use `Bound.check(Plan.test)` once. The API option defaults to false. Then use the existing raw
element projection with the evaluated index. A proven projection and an
explicitly unchecked one can use the same address. Neither licenses removing
another check, including those in `i` and `x`. No closure allocation, reordering
of arguments, spare read or wrapping of a whole expression in C# `unchecked`.

For `unsafe(() => a[b[i]] = c[j])` verify that the outer check alone differs
between builds. Exercise offsets in a slice, a nontrivial element replacement,
empty input in test mode, failure of the index and failure before the write.
Never execute an invalid unchecked address in a release comparison.

## 2. Declaration metadata

`attr` precedes the next declaration or statement. The subject is
implicit. A run of attributes has one subject, with comments permitted
between them. The optional last object names class members, record fields or function
parameters. No attribute statement goes inside a class body.

```ts
attr(inline);
export function square(x: float32): float32 { return x * x; }

attr(align(64));
attr(Table("users"), { name: Column("user_name") });
export class User { name: string; constructor(name: string) { this.name = name; } }
```

Shared binding associates each marker by identity. A missing or inapplicable
subject is an error at the marker. Functions, classes and records are eligible.
A loop needs a real target marker. C# introduces none here. The closed
program contains no call to `attr`. Only `@reference`, `@drop` and
`@finish` use `@`.

| Requested effect | C# output and limit |
| --- | --- |
| `inline` | Emit `MethodImpl(MethodImplOptions.AggressiveInlining)` on the designated method. It requests inlining. The optimizer controls actual substitution. |
| `deprecated` | Keep shared use diagnostics. Encode supported obsolescence metadata on the exposed declaration. Use an escaped single-line comment with the subject and message for parameters, structural aliases and their members. Never attach metadata to unrelated identical layouts. |
| `align` | Check the required power of two, stride, offsets and every placement. Use matching aligned allocation and free for native backing. Allocate reference payloads with AlignedAlloc, rounding the allocation size to its requested alignment, and pair every Owner with AlignedFree. Inline products require proof from a sequential field's natural alignment or an independently aligned backing. Insert a private alignment field when the existing fields underalign a value by up to eight-byte alignment. For stronger requests give each value its own aligned payload and pair Object with FreeObject, including copies and empty values. Packing alone cannot guarantee alignment. Refuse placements without a proof. |
| `cname` | Use the requested entry point on an ABI-compatible unmanaged export stub when the output supports that export. Check collisions and calling convention. Emit a separate UnmanagedCallersOnly entry using the C calling convention. Require a selected library function, synchronous and nonfailing, taking boolean, integer or float32/64 values and returning one such value or void. A boolean crosses as a byte, nonzero for true on input and exactly zero or one on output. The managed entry continues to call the ordinary method. Publish as a NativeAOT shared library to obtain the symbol. |
| Library attribute | Use the selected metadata constructor on the actual declaration or member. A missing representation, wrong target or inaccessible type is a diagnostic. |

For a separately backed value, a field-only marker goes on the actual
field of a nested single-field storage cell at the field offset. The ref
property accesses that cell directly. Property-only markers stay on the
accessor. An inline auto-property requires a plain, non-erased field
without owner storage or an address. Check every reached use before
selecting a property. Refuse conflicting destinations on one member in
either order. A constructor lowered to a method cannot satisfy a marker
that requires a CLR constructor. Apply the same destination check to a
source class represented by a struct.

Use part 27 `Program.attributes` with the source subject origin and place,
including the written parameter index or record member. An alias request
cannot change every structurally equal record. Refuse the request at its
marker site when the target cannot keep that distinction. Consume
`markerSite`, `markerRepeatable` and `markerNamed` facts. Each supported
constructor is an overload whose declared inputs give the positional kinds.
Use the chosen `marker` id and iterate `count` arguments through
`Program.attributes.argument(row, index)`. Empty names denote positional
constants. Retain argument sites for diagnostics. No target overload search. The C# reader retains the assembly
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

## 3. CPU vectors

The C# native files of `@tsonic/simd`, `@tsonic/memory` and
`@tsonic/pointers` belong to their packages in libs. Install the declarations,
rules and native project as one unit.
Use the one shared vector type, lane count, element type and ordinary operation
identities. Select a fixed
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
Compare identical bit patterns with a scalar oracle where exact, plus the
specified tolerance where allowed. Include the first and last lane, partial
tails, nonaligned starts, unavailable features, ARM64 and x64.

## 4. Explicit memory

Unfilled storage, raw pointers and allocator selection each require the
shared `unsafe` permission for that operation. Use the shared element,
extent, initialized range, lifetime and allocator contract. Keep ordinary
owners zero-initialized. Never read, copy, expose or destroy an uninitialized
slot as a Tsonic value. On partial failure unwind only the initialized values
in shared order. Use the requested allocation mode for payload bytes, retaining
initialized control data separately. Check count and byte multiplication before
allocation. Exhausting a fixed array allocation or exceeding uint32 ends the program.
An allocator or list provider that declares allocation failure translates
an allocation exception to InvalidOperationException.

Use the C# project and declarations in `libs/memory`. A local generic supplier takes closed unmanaged types as CLR
type arguments and unsigned static counts as trailing uint arguments.
For a generic owned plain list or large fixed array result the ABI transfers a
`(nint, uint)` pair allocated by NativeMemory. Verify the fixed extent and
address before adoption. This form transfers bytes directly, so unwritten
elements are never read during adaptation. The generated list frees them
with NativeMemory.Free on every exit. No package or function name selects
the adapter. For separately backed elements a supplier must initialize every
physical descriptor to zero before adoption, even when no source value has
been written. AdoptZeroed checks the release policy and the ordinary extent
and address checks. Zero descriptors have no claim. Unfilled storage may
be initialized under shared part 30.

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

Follow [part 14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md).
For a function, method, constructor with a body or interface method, pass
the whole-operation `requires.text` from its adjacent rules file through
`stateRequires`. The shared checker validates every operation of a body.
It requires an explicit acknowledgement for the designated call or
construction, including interface and bounded calls. The acknowledgement
covers neither argument expressions nor the body. An implementation
cannot add a condition absent on the requirement. An unconditional
implementation can still be called directly. Reject escaping a condition
through an ordinary function value or implicit hook. Check UNSAFE01 for an
unacknowledged call, IN10 for an unknown declaration and nested-call cases.
Emit the checked call normally. Never infer a raw access from its condition.

### Fixed arrays in source providers

Use the closed physical size limit of part 2, 4096 bytes inclusive.
An inline argument or result uses Vn<T> by value, including V0<T>.
Larger arrays use (nint,uint), borrowed for reads and transferred on
return. A generic method takes one additional unmanaged storage type
parameter per fixed array occurrence, inputs in order followed by the
result. Do not deduplicate. Substituting uint32 for T can make two
otherwise distinct occurrences identical and cannot change CLR arity.
Append these parameters after ordinary CLR type arguments. Count values
remain trailing arguments. A slice has no storage type argument.

This also applies to instance methods, including Packed.lanes<R>(),
Packed.less<Mask>() and Packed.choose<Mask,R>() with their ordinary
arguments. A constructor cannot add method type parameters. Packed uses
the enclosing Storage parameter for an inline argument, and an overload
taking (nint,uint) for a wide argument. The enclosing wide Packed storage
remains nint. Select the overload by the closed argument type.
