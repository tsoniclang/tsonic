# 6A. Native boundaries

Use the [reader](06-libraries.md) for every declaration. Numbers continue from part 6.

## 13. Selected archive calls

Use the rules for binding an archive symbol. The ordinary
typed declaration carries a symbol, a key into the declaring library's
archive table and any byte-count input positions. The table supplies
the system calling convention and the path for each supported target. The shared
checker owns the declaration restrictions and caller acknowledgement.
A checked reader in the provider owns status dispatch, ranges, failure
take and release under the library contract. It is an ordinary program body
and participates in normal reachability. Neither the callee name nor a
particular host operation chooses an implementation.

The shared command in part 21 §6 checks only reached dependencies. Resolve the selected
target archive under the actual declaring package, including the real
path after links. Require the target architecture and the exact exported
symbol. Reject conflicting providers and a missing or unsupported target
at the use. Associate the verified archive with the external identity
before emission. Mojo accepts this association once and never opens the
archive a second time. Include each selected archive once as a distinct
linker argument in the build command and as a build dependency.
Keep a program without these calls independent of the service.

### Project the declared symbol

Keep the shared declaration as the only authority for the symbol, result,
input types and the count for each span. Require system ABI and a fixed
argument list. An archive function never unwinds, reenters or retains
an address. The result is an ordinary fixed-width scalar or void.
The generated reader handles a status exactly as it handles any other
integer value. The writer never infers a status from its width.

For each distinct used external in a module generate one private typed
function. Pass the original operands to it once, in order. Direct calls
and function values use the same projection. Fix every scalar width at
the parameter boundary, including literal arguments. Project a byte
slice as a span of the same access and origin. Before obtaining any
address, compare its actual length converted to UInt64 with its paired
argument. A mismatch violates the boundary. Stop with a diagnostic
even in an optimized build. Never substitute a truncated length.

Use the static text parameter of std.ffi.external_call for the checked
symbol and the exact native result type, including NoneType for void.
Use Span.as_ref (std/collections/span.mojo lines 791–803) only as an
argument to that one call. It preserves the origin and access of the
span. Never load through an empty address. The provider must ignore it
for zero length. Keep the owners live and the mutable loans exclusive
until return. No pointer escapes and no copy or added byte is needed.
This is the single declared C call of exception 21. An unsupported
projection is a source refusal before writing any output.

Terminate at a damaged native contract, including an argument count that disagrees with the borrowed span. The checked nonreturning stop has its own ordinary native identity. Never manufacture a catchable error, substitute a default or continue in a handler. Check a corrupted count and reader rejection inside a catch.

Check a declaration with a different public
name, a second package instance, a missing symbol, a wrong architecture,
an unavailable operating system, duplicate suppliers, scalar widths,
empty and nonempty ranges, a count mismatch, an indirect call and a
failed operation followed by another call. Verify one evaluation per
argument, including the count, even on rejection.

## 14. Path arguments and owned handles

For the forms of [§5](06-libraries.md#5-forms) use these additional rules.

* Read the canonical trait path `/std/os/pathlike/PathLike`. In the
  pinned standard library a combined `PathLike & Deinitable` bound has
  no path in the document. Admit that exact combination only within the
  standard library. Do not infer traits from argument names. Require a
  direct immutable argument for every such parameter and no extra
  predicate. For this specialization use String at every matching input
  and result. Never treat an unrelated type parameter as text. Keep
  the original native function and its usual inference. Defaulted trailing
  arguments remain optional only while all bounds can be inferred.
* Identify an opaque result in the defining module by a single concrete,
  public, fieldless struct with the standard Movable and Deinitable
  conformances. The caller receives an owner. Give it a class identity
  in that module and link to the same native type. Report no copy or
  send capability. Only expose the type directly or through a returned
  owner. A function in a forwarding module keeps the original identity.
* Read public instance methods with an explicit Self receiver. Describe
  `imm` as a read receiver, `mut` as a change receiver and `deinit` as
  an owned receiver. The receiver occupies conversion position zero but
  has its own receiver facts. The first ordinary parameter has fact
  position zero. Carry writes through a failing mutable call. For an
  unsupported overload retain the omission for that member. Keep
  unsupported factory results, static operations, generic structs and
  returned loans outside this rule.
* For example, open lends two inputs and returns a FileHandle. Reading
  lends the handle and returns owned bytes. Writing changes the handle
  while lending the byte span. Close consumes it. A failure of open
  creates no handle. On either exit of close there is no second owner.
  The implicit native end is the type's own destructor. An unchecked
  constructor, destructor or operation is never made safe by its shape.
  Apply §6 separately at each native call. Never claim thread freedom
  based on a movable receiver alone.

Check one and two independent paths, a shadow trait, an extra bound, a
missing required argument, both import orders, a method with an omitted
size, failure after a write, and use after a consuming close. Keep the
separate limit checks of §6.

## 15. Foreign calls

Apply [the foreign call rules](../../../../docs/handbook/modules/platform-bindings.md)
at the declaration and again at the selected link. An installed module
uses its defining type, overload, calling convention and origins from
§§3–7 and 14. A typed native provider uses §8. A direct C call needs
an independent description of the symbol and how arguments and results
cross the binary boundary. A module description alone cannot certify a
C layout. Apply the same rules to every library.

The table distinguishes what the module reader accepts today from the
proof needed for a C projection. A required proof describes an admission
condition. It does not supply a binding. Section 13 admits only the checked scalar and byte-range form. Keep an unsupported form out of the description with its
reason. A false fact or conflicting link is an error. Every remaining
caller obligation requires `unsafe` at the use. It cannot repair a
missing layout, lifetime, error boundary or call convention.

| Form | Mojo module today | Required facts for a projection or reason to refuse |
| --- | --- | --- |
| Numbers and booleans | §5 fixed scalar widths, Bool, scalar SIMD and top-level Int or UInt | Match sign and width. Validate Boolean encodings. Refuse implicit narrowing or treating Int as Int64 behind a mutable reference. |
| Read pointer | Read input or immutable Span with checked element and origin | Keep the initialized range stable and readable for the loan. Reject a retained address or a concurrent write. |
| Write pointer | Mutable initialized inputs. No general uninitialized output pointer. | Require exclusive storage and the initialized extent on success and failure. Never construct a reference to uninitialized bytes. |
| Read and write pointer | Mutable input of the same type | Read initialized storage. Record writes on both exits. Reject overlap with a live incompatible loan. |
| Null pointer | Supported Optional values only. No inferred raw nullable address. | Give the null alternative, its meaning and permitted count separately from an empty live span. |
| Buffer and length | Read Slice through §5. A mutable Span in an explicit provider needs its own checked link. | State count slot, units, element size, alignment and direction. Check products and returned count before exposing data. |
| Record by value | A described library struct can hide fields. §8 checks fields of an explicit provider. | Verify field order, size, alignment, padding and scalar validity for the selected call convention. Hidden layout blocks a C value. |
| Record by pointer | A verified owner can lend its receiver. No inferred pointer to a C record. | Check the complete layout and lifetime, input initialization and exclusive writes. Never let temporary storage escape. |
| Result through output | Ordinary result or checked mutable input. No automatic C out conversion. | Test the status first. Load only the initialized part. Give partial writes and cleanup for each exit. |
| Zero-terminated text | String and StringSpan carry a length. Neither promises a terminator. | Supply the encoding, reject interior zero where required and hold terminated storage through the call. Check returned text before constructing a string. |
| Borrowed pointer result | Explicit provider loan with the checked input origin. A returned StringSpan is copied. | Require the actual owner, extent and access mode. Reject temporary storage, a missing origin or a result that outlives the input. |
| Owned pointer result | §14 can carry an opaque owner. An address alone is no owner. | Adopt once with its actual release operation. Handle null, failure and all early exits. Refuse an unknown destructor. |
| Constant or static | No general import of a module variable by its spelling | Require exact type and initialization. Copy a constant. Mutable state needs verified synchronization and thread restrictions. |
| Variable arguments | §5 defaulted parameters have fixed known types. Open variadic declarations are omitted. | Fix selector, promoted widths, argument count and fixed prefix per shape. Reject a call to open, fcntl or ioctl without those facts. |
| Callback | Explicit provider callback with checked invocation facts. No arbitrary C callback from a closure. | Require a live context, calling convention, repetition, overlap, thread, failure route and final revocation. Never unwind across C. |
| Error number | A raising module call reports failure. Its displayed text does not identify an error code. | State the precise failure predicate. Save the documented code immediately before allocation, cleanup or another call. Preserve an unknown code. |

Mojo 1.3.0 `std/ffi/__init__.mojo` lines 1166–1217 take a static
callee, a register-passable return type and the actual argument types.
For a variadic C function use the verified `num_fixed_args` even at a
site with constant arity. For example, a three-argument open has two
fixed arguments. Apple arm64 passes the trailing argument differently.
A fixed arity at the source alone does not prove this convention.

### Evidence and remaining cases

- `test/reader/libraries.test.mjs` lines 26–38, 91, 151 and
  381–423 cover unknown obligations, omission reasons, writes on
  failure, defaults, nested types and accepted and rejected span origins.
- `test/reader/native-fields.test.mjs` lines 17–82, 129, 163 and
  216 cover provider fields and type arguments, alias identity,
  alignment, origin selection and destruction of nullable owners.
- These are module and provider cases. They do not establish a general
  C link. For each new projection require a valid case and a refusal
  for every missing fact in its row. Include null versus empty, short
  output and failure after a write, callback revocation, an overwritten
  error number and the variadic calling convention on both supported
  hosts. No coverage of these C cases is claimed here.

## 16. Process storage

A process slot is an ordinary package call. Preserve its checked factory, transfers and native storage. At an installed boundary test recursive entry, failure rollback, waiting, publication, one end per factory and live detached readers. A process service cannot add a driver requirement to an unrelated call.

## 17. One route to a native declaration

The module and external contracts give both explicit files and installed
modules to the ordinary import reader (§2 and §2.1). Each checked
overload has its native identity there. Bind its exact id once.
Use the same selection for a direct import, alias or re-export.
Resolve generic scalar alternatives when the reader projects
the documented overload. The command never projects a second
written signature, chooses a second overload or redirects a
declaration to a module through a rule. Native providers and
symbols from archives retain their separate checks. Class
representation still comes from the selected class form.

Check direct and forwarded imports, missing native declarations,
wrong inputs, an unsupported type and a generic numeric overload
on this route. Reject a second module rule in shared parsing.

## 18. A static member without value inputs

A unique public struct can supply a static call even when no value
of that struct has an ordinary projection. Use the same defining
module and member identity as for other methods. The installed
document must give a default for every parameter of the struct.
An inferred parameter without a default does not qualify. Never copy
a default expression into the output.

Expose a public static method with no arguments and no method type
parameters using its projected result and ordinary failure and safety
rules. Reject ambiguous zero-argument calls. Preserve the existing
value checks for constructors, instance methods and returned handles.
An owner admitted only to name static calls supplies none of those.
The call uses the native type name and method without an object.
Mojo evaluates the defaults of that type.

Check a real query of the target architecture. Check that omitting
an acknowledgement still fails when the method supplies no warranty
and that a type requiring an argument is not silently specialized.

## 19. Copy bits between scalar numbers of the same size

Use the defining module `std.memory.unsafe`, version and exact
signature in §6 for the SIMD form of `bitcast`. The pinned source
in `std/memory/unsafe.mojo` lines 33–39 and 57–76 requires equal
bit widths. The input and output each have one lane, that is, one
number. The input fixes the source type and width. The result width
defaults to the source width. The native operation copies bits and
has no address, storage, or lifetime condition.

Offer one overload per numeric input of §5. Its result parameter
is bounded by the numeric types of the same size. For example,
`bitcast<float64>(bits)` may read a `uint64`. A `uint32` cannot
give that result. Preserve the exact input type even for a literal.
Use the ordinary explicit parameter link from the result, with
`DType` as the parameter kind. Require a single numeric result at
the selected call. Render that kind with the existing numeric name
in the output tree. Neither an ordinary type nor a union of several
types is a native `DType` value.

Only the checked projection has the warranty in §6. Other signatures
and versions receive no such warranty. No checked case depends on
native assertions. Check signed and unsigned boundaries, both
directions for negative zero and a NaN payload, and widths 8, 16,
32 and 64 at all three settings of §6. Refuse a width change and a
result outside the set of numeric types before writing Mojo.

## 20. Keeping a scalar observable

For pinned Mojo 1.3.0 use the exact defining module
`std.benchmark.compiler` and the signature
`def keep[T: AnyType, origin: Origin[mut=origin.mut], //](ref[origin] value: T)`.
The checked source in `std/benchmark/compiler.mojo` lines 25–51
takes the address of its input only during the call and passes it
to an empty inline assembly statement with a memory clobber and
side effects enabled. No access survives the return. It does not
modify the argument, call user code, fail or depend on thread state.
Every initialized scalar is a valid argument.

Offer the ordinary numeric scalar widths and boolean as read inputs,
with void result, no extra condition and permission on any thread.
The Mojo compiler infers both parameters from the scalar argument.
Keep the call as a statement even though it returns no value.
Apply the same review through a re-export. Do not apply it to
`black_box` or a different overload, version or defining module.
Check a reached uint32 comparison in the installed program and
inspect its release output. A barrier supplies no timing guarantee.

## Raw addresses

The raw author must establish the exact source rights, initialized extent, alignment and backing for each access. Keep the selected element type even when the machine address has one representation.

Use the immutable role `pointer.Pointer` for an implicitly copied
`Pointer[T, MutUntrackedOrigin]`. Keep each pointer's actual closed
element type. Do not substitute a host integer or a pointer to a
temporary. The caller holds the memory contract obligations in every mode.

- `pointer.read` reads p[] once. Copy the whole representation while
  the address is live. `pointer.write` passes an independent complete
  value to p.write. Use this projection only for a Plain value with
  the required copy and trivial destruction. No prior element is read.
- `pointer.offset` applies unsafe_offset once using the signed element
  displacement represented as Mojo Int. Width and provenance are
  caller obligations. An empty or one-past location remains unread.

- `pointer.copyPrefix` uses unsafe_memcpy once on the live disjoint
  initialized prefix. Zero count touches no memory. Do not scale an
  element count twice. Keep these four bounded forms within A-2327.

Check independent names for a role, identical names without a role,
duplicate provision, unavailable roles, function values, the inactive
OS branch, signed offsets, empty storage, aliased write input, fixed
aggregates and unsupported layouts. Check resulting Mojo and the
shared command together. A successful source read is insufficient.

### Changing the element type

Only the checked `pointer.cast` method selects this conversion. Use
the element type of its closed result `Pointer<U>`. Evaluate the read
receiver once. Apply Mojo's `unsafe_bitcast` with that element type,
without a load, store, copy of the element, integer or change of origin.

Mojo 1.3 declares this operation with no access to the origin. Its
result retains the address space and origin. Therefore the conversion
itself needs no claim of size, alignment or initialization, including
at the end of storage. It grants no access. Each later operation still
requires its own [the storage contract](../../../../libs/packages/memory/design/LLD.md)
acknowledgement and facts for the new element type. Free only through
the original allocation contract. Check a round trip, a changed
element stride and conversion without access at the end of storage.

### First address of a slice

For the library and memory contracts select `pointer.address` by its checked
role. Use the supplied span once. Its `unsafe_ptr` already includes
the offset, even at the end. Never take the address of the span
itself, index it, copy elements or make an exclusive loan for a read.

Convert the returned pointer to the raw address contract’s untracked representation.
Mojo 1.3 requires equal mutability on both sides of `unsafe_origin_cast`.
For a read span only, use `unsafe_mut_cast` on the raw pointer before
that conversion. This changes the carrier. It gives no permission to
write. A mutable span needs only the origin conversion. The caller
acknowledges lifetime, stability, access and bounds. No use may write
through a read address, including after a cast or onward transfer.
Empty and one-past pointers cannot be dereferenced.

Check both modes at nonzero offsets, a write visible through the
original storage, an empty suffix and both missing acknowledgements.

## Text and native inputs

At a selected boundary with a proven ordered byte range use text[byte=first:limit]. Retain the backing and check scalar boundaries, order and extent at the declared points before indexing. Never treat a foreign offset as a boundary. Form an owned String when the loan cannot outlive the call. A read of foreign bytes uses String(from_utf8=bytes) once. A documented optional decoder converts only a decoding error to absence. Use StringSlice only with proof of live, immutable backing through last use. Check empty and multibyte ranges, equal copies, reversed endpoints, unrelated backing, invalid bytes and mutation after owned decoding. The package owns the text operation and its failure rule.

### Borrowed reader documents

A document owns its types and inputs. The table of descriptions
owns its handles. Borrow each record for the scope of a comparison
or while reporting it. Retain only the matching index across a scan,
then borrow from the original collection. No copied document or
handle can stand for an entry in that collection.

Use the reader export selected by `binds` with the authored contract and exact import id. Verify the actual ABI and documented type parameters separately. Ambiguous owners and overloads fail. Preserve receiver escape facts apart from written parameter zero. Require complete supplier evidence, retaining the ordinary callable through forwarding and wrapping only at the bounded call. Captured storage must outlive the whole checked handoff, including join where required. A named function without captures needs no dummy field.

## Errors at a native boundary

`Error` of Mojo and `Failure` of the program are two types. A native function that raises `Error` is called under a `try`, and its handler converts the error once with `fromnative`. After that only `Failure` exists. The call gets a `try` of its own whose handler does only `raise fromnative(error^, place)`, also inside of a function that already raises `Failure` and inside of an end. The methods and fields of Mojo’s own `Error` that a program reads, such as `text`, come from the converted failure.

A raw pointer in a native signature has the untracked origin of its access: `Pointer[T, MutUntrackedOrigin]` for a result, and for an input also `ImmUntrackedOrigin`.

The reader compares each public field that an external class declares with the documented field of the native struct, also if the program never reads the field. A missing field and a different type are `MOJO_LINK` at the declaration of the field.
