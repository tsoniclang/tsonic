# 6. Library bindings

Continue [the library design](06-libraries.md).

## Native ownership and initialization

* `GetEnumerator` can fail before there is anything to dispose. After success
  run `MoveNext` then `Current`. Dispose once on exhaustion, failed step,
  early exit or owner release, marking the enumerator ended first. Apply
  shared release error priority. Omit an implicit step or disposal that
  needs an acknowledgment at a site with no source spelling. Foreign
  `IAsyncEnumerable<T>` without immediate close is refused at its use (CSHARP_LINK).
  Generated async sequences are covered by part 5.

* Take a snapshot of a foreign error's text at arrival. Translate declared
  failures and preserve caller ownership as in parts 3–5. A wrapper for
  input conversion cleans any constructed elements on a partial failure.
  Establish all transfer obligations before the first fallible conversion.

An IDisposable receiver owns the managed Text cells for its
immutable borrowed string results. Reuse equal snapshots by ordinal
comparison. Drop the lookup before receiver disposal or detachment. The shared
loan limits their use. A scalar sequence can cross through IEnumerator
with exactly one owner of disposal, including on early close.

## Native signatures across modules

Use part 1 for required providers, including layout references without calls.
Inspect evaluated Compile items except prior output. Keep one compilation per source project and selected framework. Parse a linked file in each owning project with its Using items, language version and effective defines. Resolve partial types in that compilation. Pass dependencies by project reference within this graph and use the selected images for ordinary references. Respect ReferenceOutputAssembly and DisableTransitiveProjectReferences.
Return one metadata image per source project. Associate each import with the declarations in its own file and project. Only add sources without an SDK owner to the consuming project. Check the imported provider's project reference before inspection.
Do not execute targets to manufacture missing facts. Use part 7 for stale inputs. Require the pinned SDK and pack for app and suppliers. Check owner array element types.
For a fieldless copyable value carry Roslyn's public, unmanaged, non-ref struct answer from the declaring tree through the type binding. Check it on type demand at the declaration, even without a method call. Accept a private long in Stamp. Refuse a string in Stamp or inside a nested field with CSHARP_LINK. A ref struct cannot cross as an ordinary value. Check public access through all containing types. Reject positive arrays of unknown stride.

For a generic source struct construct the definition with int at each parameter, including containing types, outermost first. If Roslyn reports managed storage, record never. Otherwise substitute string in one potentially managed position at a time and record the positions that now fail. An empty set accepts every substitution. Check the recorded positions against the selected CLR representations. A struct storing T but ignoring U admits int and string in that order only.
Check file, declaration and public field defects at the declaration. Use the SDK's C# compiler for generic call constraints. Check the projected physical signature at each closed application.
Group the inspected source methods by declaring type, member, form and
arity. Publish one binding per family. Compare each complete candidate
after substitution, including convention, ordered parameters and result.
Require exactly one match. Check its own caller obligations. When none
matches report the first differing position with expected and found CLR
types from the candidate with the longest matching prefix. Use metadata
order to break ties in diagnostics only. Preserve nested type identity in
owner arrays and task results. Check delivery and disposal after matching.

Keep each demand site with its selected binding through adapter creation and inspection in that order. Check each closed ABI at its first use. For `id<int32>(1)` then `id<string>("x")` an incompatible second substitution gives CSHARP_LINK at the second call. Test id<int32>(1) against where T : class in the SDK build.

Read public instance fields of the original CLR definition from the inspected
image. Compare visible names and types at the value declaration. Ignore
private containment. Preserve the declared owner for construction and method
receivers. For a tuple value check every ordered component recursively.
Select a no-escape span or copy from the inspected parameter before calling.

Read named scalar constructor fields in order. Only a value copy gets independent storage.
For each exclusive receiver follow the write effect of the selected exit. Free functions returning tuples keep positional mapping.

For optional arrays distinguish absence from a present empty array in both
directions. Convert a successful managed task carrying an array or a CLR
handle on the owning dispatcher. Until delivery the managed result belongs
to the provider. Abandonment must not construct a managed list or acquire a retained owner.

A list of managed references crosses as a CLR array. Import and export
ordinary references. Preserve independent array storage when specified.
On failure release owned elements of a partial conversion, never a
borrowed object. Apply the same rule after awaiting a native task.

## Synchronous span inputs

For native read results with verified origins, copy Boolean or numeric scalars per part 3.
A read Slice<string> requires ReadOnlySpan<string> over converted strings for the call.
Only the visible elements are converted. The span requires no second copy.
For a read loan of text or a byte list, allow a native source signature
to choose `ReadOnlySpan<char>` or `ReadOnlySpan<byte>` when the operation
is synchronous, the parameter has `escapes: "no"` and it is not retained.
Use ResultBinding and the input retention rule. A result loan from that
input excludes this conversion. Text spans count UTF-16 units and list spans
cover only the live elements. Keep the owner alive for the call. Check the
CLR length before constructing a span. Excess exhausts resources as in part 2.
A string parameter can reuse an entire backing string. Otherwise supply the exact range.
The C# call resolves the conversion from a stack-only argument. An ambiguous
overload requires a unique supplier method. Assembly descriptions still
use the selected metadata signature.

## Source member identity

Use `External.declaringClass` for a static member even if that class has no closed layout. A receiver denotes an instance method and `constructs()` denotes a constructor. The overload index comes from the complete source family and can identify a refusal. C# methods retain their common name. Select the member by the closed argument types and passing modes. Never renumber the family from reached applications or parse an opaque rules id.

### Owner delivery and optional callback arguments

Keep disposal until adoption. A detached recipient disposes a late result once.
Foreign.End detaches before Dispose and captures its exception as Fault.
Clean up failed adoptions. For an array of owners release the imported prefix
and dispose the unclaimed suffix. For cb(s,t) protect ownership through handoff.
Preserve optional text presence independently of its value, including empty text.

## Platform services

Apply [HLD §9](../HLD.md#9-dependencies). A proposed entry needs the exact symbol, argument widths, extent, encoding, limits, ownership, lifetime proof and matching release. Preserve cleanup and writebacks on both exits. Neither a package nor its caller may pin a buffer or use an unchecked access.

## 13. Types reached through another signature

When the project asks for member names, close the imported types over
their checked signature dependencies. On each newly reached CLR type
provide those instance members, including inherited members, under the
same assembly and type identity as an explicit import. Charge the normal
budget, reject the same unsupported signatures, and visit each identity
once. Names reached this way do not become exports of the original
namespace. Process references from members of these types in turn.
For example File.Open returns a FileStream whose inherited Dispose and
own SetLength must resolve without an independent FileStream import.
Do not enumerate the entire surface of dependencies for an empty request.

The array head with owner System.Array and its typed get, set, length
and toList operations has one identity, including when named explicitly
as ClrArray in System. Bind the same head for references in all modules.
Prefer direct handle passage where identity matters. Additionally, for
a by-value, non-null vector parameter with a direct primitive element,
offer an owned list input at the identical native signature. Transfer
its elements to one fresh managed array at the boundary. Keep the
ordinary handle overload. No writeback, borrowed list, returned loan,
ref parameter, nested array, platform object or implicit shared owner
may use this form. Check the complete signature and overload ambiguity
rules for each form. Native code may retain the transferred array.

A concrete enum with a supported integral value__ field has one
additional value constructor with exactly that field's width and sign.
Keep the field private. Derive the conversion and signature from the
selected enum definition and issue an integral-to-enum conversion
to that exact native type. Do not introduce conversions between enums,
infer a numeric base from the first constant, or narrow a wider input.
A named constant still uses the selected metadata field directly.

## 14. CLR parameter names in descriptions

An assembly call is positional. A metadata name is not a source binding.
Give each visible input a unique legal argN name by its position after
hiding out parameters and omitted defaults. Apply the same numbering to
callback and expanded inputs. Use exactly those labels in origins.
Keep this for the receiver. Preserve the original CLR signature, member,
argument order and output field names. Never publish a reserved word like
arguments as a binding in an imported constructor. This matters even when
only a different overload of the same constructor is called.

## 15. Foreign operations

Apply [the external declaration rules](../../../../docs/language/BOUNDARIES.md)
to every library. The import reader owns .NET identity, direction, lifetime
and physical layout. The generator owns any selected P/Invoke adapter,
its cleanup and its unsafe inventory. Do not add a package-specific
projection. No new native permission follows from this table. Require
a checked declaration, explicit acknowledgements where applicable and
an admitted physical binding. Refuse incomplete evidence before emission.

| Shared form and facts | .NET or P/Invoke form and limit |
| --- | --- |
| Fixed scalar with signedness and boolean convention | Use the exact CLR width. A C boolean needs an explicit width and valid values. Never assume the CLR default marshaling width. |
| Readable T with initialized extent | Use in T for a call-only managed loan. Native code needs stable layout and a proven lifetime. Refuse an unbounded or retained loan. |
| Exclusive output with write facts | Use out T. Expose only initialized fields on each exit. Reject a possibly unwritten visible result. |
| Initialized read and write loan | Use ref T. Reject overlap, unproved writes and reentry that can access the same mutable range. |
| Null alternative | Pass a nullable reference or an explicit native null under the specified count rules. Preserve empty and null as distinct if required. |
| Slice with capacity, unit and actual count | Use a scoped ReadOnlySpan or Span in managed calls. Validate conversion and counts before exposure. The generated service boundary owns stable call storage. No retained span or unproved pin. |
| Closed record by value | Use a matching struct. A native layout proof includes fields, alignment, packing, padding and ownership. No managed reference in raw bytes. |
| Record pointer | Apply in, ref or out to one aligned record with the same proof and a valid lifetime. |
| Lifted output | Test the documented status before reading outputs. Preserve writes on failure and release every acquired partial result exactly once. |
| Terminated string | Use the declared encoding and terminator at the native boundary. Reject forbidden internal zeroes and unrepresentable input. Managed strings keep their length. |
| Borrowed pointer result | Require origin, extent, alignment, valid contents and a stable owner through last use. A transient pin cannot supply it. |
| Owned pointer result | Use a matching SafeHandle with explicit deterministic release and the prescribed invalid values. Reject an unknown deleter or aliasing transfer. |
| Constants and static values | Use metadata constants or checked accessors for live static storage. Never fold a mutable read. |
| Variable input count | Require a fixed, promoted ABI signature for every admitted call form including open, fcntl or ioctl. Reject dynamic C varargs and guessed argument types. |
| Callback | Match calling convention, invocation thread, reentry and retention. Retain the delegate through the final possible call, revoke once and contain failures at the native boundary. Reject unknown retirement. |
| Error after call | Capture the specified last error before cleanup or another call using SetLastError and GetLastPInvokeError where applicable. Project a genuine System.Exception thrown in source exactly as at a managed call. Preserve kind, native number and message. Never match a type by text. |

Require positive and refusal cases for the actual ABI, including
partial failure cleanup, before admitting a foreign binding.

## 16. Runtime operations

Read the reached ExternalId and `program.external(id).rules` first.
Use only [shared writer boundaries](../../../shared/design/hld/writers.md).
Use the device plan in part 9 and the exact SIMD, unfilled memory
and pointer obligations in part 10. Parts 5 and 5a own task suspension,
package reporting of uncaught failures and executor input. Section 18 owns host conversion
and claim. A fixed system test becomes a constant. A portable target
uses the checked system branch.

Bind a representation operation only at its checked discriminant and
closed signature. A type argument enters it by its metadata name, a scalar as `System.Int32`. Require one validated link. Never discover a service
by package path or spelling. Other services, including timers, thread
entry, file operations and stack capture, are ordinary bodies or native
links. They introduce no request into selection.

## 17. Checked archive calls

For each reached ForeignLink, request its declaring package instance,
archive key, target system and exact symbol from Output.archive. Use
linux for Linux x64 and macos for macOS arm64. This command builds for
the current platform. No cross-target fallback. Stop on FILE06. The
shared command owns the path, instance confinement, machine and symbol
checks. Do not search upward through package directories, rescan native
symbols, request an inactive archive or ask for a CLR provider. Use
one selected image for all keys that resolve to the same physical file.
Use the system C ABI. Refuse unsupported scalar widths, borrowed
outputs, retention, callbacks and unconstrained pointers.

The package ships both the static archive and a shared image from the
same build. Ordinary .NET uses the shared file. Tsonic emits only. The
generated .targets imports a copy item for build and publication, with
a generated image name keyed by the selected package instance and
library. Emit the import argument in the build line only when required.
Never invoke a native compiler or linker in the user's build. Image
selection belongs to one command function until shared package selection
provides the checked shared file. For staging, replace the final .a of
the selected real archive path with .so on Linux and .dylib on macOS.
Require a regular companion in the same real directory and protect it as
a build input. This is a
producer convention during development, no new manifest property.
Native AOT may link the static artifact directly if selected in future.

Emit a private exact-entry DllImport for each reached link in the
isolated ForeignCalls.cs file. Use fixed width CLR numbers and void.
Obtain a blittable byte reference from Slice.Element(0) for nonempty
ranges during the call only. Restrict lengths to the initialized extent before invoking
native code. A zero range supplies a local dummy byte and count zero,
never an element read. The managed interop stub keeps each actual
reference fixed until return. Use one ref parameter for exclusive data,
one in parameter for read-only bytes. Only the declared calls without
retention, reentry or throws are eligible. Validate mutable and readable
ranges are disjoint wherever one is exclusive. The foreign operation
never sees the CLR container. No C# unsafe context, pointer conversion
or temporary byte copy is needed. The reader owns status, extent and
ticket interpretation.

## 18. Caller failure and damaged installation

Resolve `failure.host` and `failure.claim` only by the reached driver
ids. Preserve the payload, kind, code, place and immutable message
once. Keep the distinction between missing detail, zero and an empty
string. Do not interpret exception text. Transfer the same error
through completion, source inspection and rethrow. Part 3 owns the
operation site and replacement by later failing cleanup.

Use the ordinary selected declaration to read native detail. A nonmutable
Error input passes its original exception as System.Exception. Match the
same signature for a direct or optional owner result. A generated
host fault implements `Tsonic.Native.IHostFailure` in the inspected SDK
contract. Expose Kind, Number, Code and Place from the original payload.
Read a present kind before inspecting the CLR cause. Zero denotes Other.
A missing kind leaves cause classification to the platform. Keep the
claim bit private to the original fault.

A terminal
installation failure has the declared no-return effect and cannot be
caught as an ordinary source fault. Neither call determines driver
demand. Claim uses exclusive access to the original offer state.
Return true exactly on the transition from clear to set. Neither invoke
a handler nor replace the fault. Check a fresh ordinary error, repeated
access, rethrow, preserved host detail and independent equal messages.

## 19. Native owner lifetime

A local endpoint and a lease are ordinary declared owners. Require the
actual origin, access and end on the selected call. Never substitute a
descriptor number for its owner. Reject admission after close. Keep the
resource live through the last admitted lease and retire it on both
exits. Exercise a failed registration, a close racing admission, a late
completion and two resources sharing a descriptor number in succession.
Only the package performs physical cancellation and disposal.

## 20. Installed CLR members

Import the containing namespace and use its real CLR member. For
example import Math from System and call Math.Sqrt. Use §21 for a
local implementation. Only an archive can supply a foreign symbol.

## 21. Explicit C# source imports

The shared collector in the module, external and command contracts asks Target.sourceEnding()
for the exact suffix .cs. Target.ending() independently supplies .cs
for existing declared providers until their removal. Neither path probes
an adjacent file on a failed reader lookup.

Use the checked Use.source path for a file, and the installed CLR
namespace for an import with null source. Key a file module by its
installation and canonical relative specifier. Group requests before
reading. Two directories with a Tools.cs are distinct. A second alias
of one file keeps one actual CLR type and member identity.

Identify each tree by project, selected framework and path. Keep linked files in every owning compilation. Refuse a file import with several owners in its package.

Inspect a file as part of the selected SDK compilation. Use the SDK
inspector's Roslyn trees with the project language version, symbols,
global usings and restored compile references. Include explicit
package files in that compilation and the final SDK build exactly
once, even when the SDK excludes node_modules. Ignore previous output.
Record project inputs, source files, dependencies and inspector input
for invalidation. Never load or execute the inspected assembly.

Use Roslyn to associate public type declarations with their own file
and CLR metadata names. A source import sees only the public declarations
from that file. Read the emitted image with the same Assembly, Reader,
member checks and adapters as every other CLR import. Preserve the
real containing namespace, including the global namespace. Report
invalid source at the import. Retain each unsupported member's own
diagnostic without rejecting its usable siblings.

Require the source compilation policy below and the external contract
evidence for a source operation. Respect RequiresUnsafe. Preserve the condition
on excluded operations including DllImport and LibraryImport without
a compiler guarantee. A referenced assembly gains no source proof.
Check the same type through two aliases, conflicting simple names,
a conditioned call, a missing file, a malformed file, and the
five managed socket operations without an unsafe switch.

In command/source use the evaluated Compile items outside the generated
output, then add each checked import once. Give the inspector the same
restored compile images. Compile a deterministic reference image in
memory and check the full bodies before accepting it. The image consumes
the ordinary byte and member budgets. Keep its provenance on that one
Assembly. Do not infer provenance from its name, bytes or folder.

Use each file's declared names to resolve imports before the ordinary
member walk. Private signature names, other namespaces and overload
identity remain those of §13. Check aliases of one file, equal basenames
in separate directories and a public declaration reached only through
another signature. Record the explicit files excluded by the SDK and
include them exactly once through the application build targets.

Use the project's evaluated language version, defines, features,
implicit usings, Nullable and CheckForOverflowUnderflow. A file's own
nullable directive takes precedence. For example a public EndPoint
factory in an annotated file keeps its non-null return type even if
the consuming project disables annotations. Check the same contract
in both project modes. The ordinary source check never enables unsafe.

### Explicit raw native files

Use the SDK parser with the project's symbols to partition the input
once, before constructing the source images. An explicitly imported
C# file with an active `unsafe` keyword belongs to the raw unit of
part 10. Comments, strings, disabled text, escaped identifiers, a
Tsonic acknowledgement and a project switch never select it. Ordinary
SDK files and generated application code keep unsafe disabled. Do
not move an unimported file into the unit to repair a dependency.

Inspect raw trees as a library with the restored compile references,
the project's C# settings and the SDK usings that Roslyn resolves in that
unit. Supply exactly those directives as a checked input to the raw SDK
build. The application validates the complete set, including aliases and
static imports of its own types. Only the raw compilation allows unsafe.
Check bodies, preserve the source file of each public
name and mark its metadata image as raw. A dependency back on the
application would form a cycle. Diagnose it in the raw compilation.
Inspect ordinary source against that reference, never the reverse.
Charge both images to the same budgets. No implicit memory safety proof
is available for a raw operation. Require an explicit declaration of the caller condition. An explicit `requires: "nothing"` states there is none. Reject omission. Require the checked acknowledgement for a residual condition. Preserve any independent RequiresUnsafe obligation. Use the shared statedRequires fact for a raw file and the checked residual for RequiresUnsafe. For a pointer signature
preserve the pointee type through binding. Only the isolated side can
convert between a physical address and a CLR pointer. A managed origin
must stay pinned through its last physical access.

The command records the inspected byte digest and path of every raw
input, including imports already among Compile items. Remove exactly
those files from application compilation. One isolated SDK compiler
invocation takes those files and the independently checked generated
storage primitives when present. Validate each digest before compiling.
Reference the result from the ordinary project. A file with no raw
syntax remains an ordinary source even next to a raw file. With no raw
file or selected storage primitive there is no isolated build action.

Give a file its own module even when all requested names are omitted.
Keep the compilation digest on that module so a missing declaration
is diagnosed against the import. A declaration in a sibling file does
not satisfy that import or extend an installed namespace.

## Struct owners

A struct owner stays inline. ForeignValue<T> in `storage/ForeignValue.cs`
holds the struct and one bit that says whether the place still owns it.
A default struct has no agreed meaning in provider code, so a vacant
place never calls Dispose. No operation creates an object or boxes the struct.

| Source use | Generated argument |
| --- | --- |
| owned input | `a0.Value`, then `a0.Detach()` after the last conversion that can fail |
| `mut` input | `ref a0.Value` |
| read input | `in a0.Read` |
| method that changes the struct | `a0.Value.leave()` |
| readonly method | `a0.Read.held()` |
| result | `ForeignValue<Grant>.Create(call)` |
| end | `End()` calls `Dispose` on the stored struct through its type parameter |

A by-value struct parameter takes ownership. A lent input requires a `ref`
or `in` parameter. A link that would lend by value is refused, because
the callee would hold a second owner. A lent optional struct owner has
no CLR form and is refused too. ScopeBody accepts classes only.

There are two sources of ownership, with one rule each for classes and
structs.

| Source | Evidence in the metadata |
| --- | --- |
| The reader infers an owner | The type names Tsonic.Native.Owner directly |
| The author states `category: "owner"` and `release: "platform"` | The type or one of its base classes implements System.IDisposable |

A stated owner can therefore wrap a type of .NET that nobody can change:
FileStream, whose base class Stream implements the interface, is held by
Foreign, and AsyncFlowControl or MemoryHandle stays inline. Dispose is the
end in both cases. IDisposable alone never makes the reader infer an owner:
such a type stays a copyable handle until an author states its end.

The reader walks the base classes through the inspected assemblies and
records the result with the type link, together with the form of the
type. The writer refuses a stated owner without this evidence with
CSHARP_LINK, "Grant has an end, and its native type does not implement
IDisposable." A method of a disposable struct that is not readonly needs a
`mut` receiver, for stated and for inferred owners alike.

## Bounded provider signatures

Shared 14 §4 and [part 5a](05a-executor-boundary.md#bounded-native-inputs)
apply to every explicit native source. Include the same approved source
`sharing/Bounded.cs` in the SDK inspection compilation and the generated
application. Keep it out of the imported file's exports. Its definitions
in the inspected application are the public Tsonic.Native types. A type
reference to an identically named class in a different assembly proves
nothing. Require the inspected definition, arity, mode and original link
identity. Keep the normal SDK diagnostics for duplicates. Compile one
copy, including when an imported file contains unused signatures.

| Public definition | Checked input | Generated argument |
| --- | --- | --- |
| ScopeBody<G> | Fresh, read callback (s: G) => void | A single invocation on the caller, lending the provider token to the selected dispatch |
| BoundedJob | Receiver, owned nullary job returning void | A single start consuming the binding and returning the synchronous join action |

Both inputs are by-value ref structs. They cannot escape the call.
Their internal constructors accept only the necessary capabilities.
A default capability grants nothing. At the adapter, take a local copy
of the read callback binding and invoke it through its normal dispatch.
Move a job binding into the worker exactly once. Until the native start
claims it the adapter owns cancellation. On a failed start the accepting provider ends
the claimed job. A provider first reserves space for the join and
invokes every join before returning. Borrowed data stays in the checked
managed owner through the join. No borrowed stack reference enters the
worker delegate. Do not recover a closure by adjacency.

A provider class or struct that names Tsonic.Native.Owner directly among
its interfaces is a noncopyable platform owner. Owner extends
IDisposable, and Dispose is its end. The inspected source image must
define that interface. IDisposable alone, an inherited implementation or
an interface of the same name in another assembly gives no ownership. The reader
takes the evidence from the interface rows. Use its actual
reader identity for the class, each generic application and each
member. Forward the exact payload representation as a generic argument,
including a type with a release policy. Check every method and owner
type parameter at its original CLR position. A nested stored handle
uses the same arguments on publication and on retrieval. Include the
executor and delegate parameters exactly as in [part 5a](05a-executor-boundary.md).
A bound operation uses its normal method link and closed receiver.
The checked parameter bound must agree with the signature conversion.
Use no package or member name to recognize the operation. Exercise
an unrelated source file and different export names, generic owner
inputs, a handoff and a returned failure.

### Stored arguments of a copyable handle

Close a generic source handle over the physical types of all stored
arguments. Select this contract by owner before examining record-shaped
arguments or results for ordinary product conversion. For example, an
allocation with a record payload returns `&T1` from its accessor.
Substitute the record for `T1` and preserve the byref marker. Reject
a mismatched signature without retrying as a product. A copy aliases the same CLR object and ends no payload.
Emit a constructor as a call with the checked argument list, including
an empty list. Transfer an owned argument in its selected representation, including
its cleanup duty. A method returning it by value transfers that duty
back. For a field lent from a copyable handle by a receiver-only
accessor, pass the handle by value and return the field by CLR ref.
The handle identifies the same object after a copy. Keep the ref through
a confined call or return. Only a stored loan needs the handle and a
projection that can find its field again. Use that same accessor as
the projection. Keep a read grant read-only in the language. Never
copy the field or cast a readonly reference. Check both uses of one
accessor, two distinct arguments, a recursive payload and an interior cell.

### Evidence on source operations

In an explicit SDK source, a method signature establishes types, modes
and calling convention. A local public runtime definition can additionally
establish a bounded input. Pass `region` with `fresh` or `receiver`
through the ordinary reader fact channel.

Publish only established restrictions. A user method's signature alone
does not prove thread independence, failure, reentry or retention. Leave
those facts absent. Preserve an explicit unsafe condition and use
`requires: nothing` only with the existing SDK proof. A source delegate
parameter alone supplies no retention or invocation schedule. A literal
field with a proven constant value keeps its established guarantees.

The shared checker owns completeness for direct calls and compares the
stated evidence with a bound declaration. Use the checked operation's
effects at the adapter. The declaration keeps its own contract and the
reader link of the selected static or instance method. SDK ownership
carriers use their actual type parameter, including in the result of a
generic factory. Do not turn its payload into an optional CLR handle.

### Pointer signatures of isolated native methods

Use `referSource` with the installed supplying instance, selected
module and exported pointer type. Retain the element type in the
reader signature. Do not introduce a
second class or match a pointer against an integer. For a selected
static operation over scalar words and pointers, validate the exact
parameter sequence and result against the closed declaration. Emit
a typed call in the isolated compilation. Its public entry uses
native-sized addresses. Cast to the original element pointers only
there. Keep the C# method name and all types bound to the inspected
signature. Pin each managed input for the duration of the call and
release earlier pins if a later preparation fails. Recovered physical
addresses have no managed owner. Refuse signatures that would lose an
origin required by the result.

For a generic pointer binding, require exactly one unmanaged method parameter T. Match the inspected static signature and the closed T. Accept uint to T*, T* and uint to void, or T* and uint to ReadOnlySpan<T> or Span<T>. For a span result require the declared read or exclusive grant from the first input. Use the original allocation and a checked range. Apply the physical layout of part 10 throughout. Keep the method's actual declaring type and name. Only the isolated bridge converts between native-sized addresses and typed pointers.

For an imported layout query, read the generic parameter flags, its
unmanaged marker and the count of constraints together. Expect one
constraint for the unmanaged parameter and zero for an unconstrained
one. Compare counts in the unsigned metadata row domain. Refuse other
constraints before exposing a parameter as `Plain`.

A reference adds no implementation or raw compilation by itself.
The project must already contain that source through an ordinary
import or an explicit request. Use the same path and identity in
installed tests. A transferable interface can be consumed in a
worker only under the published transfer and loan evidence.

## Native effects in emitted source

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| WriteEffect.None | `observe(x)` | External normalWrite and failureWrite separately | No writeback for that exit. |
| WriteEffect.Contents | `bump(p)` | External normalWrite and failureWrite separately | Retain the owner and preserve the specified content changes on that exit. |
| WriteEffect.Replace | `reset(x)` | External normalWrite and failureWrite separately | Follow the replacement route for that exit including old owner cleanup. |
| Condition.AboveMinimum | `host(n)` | Checked provider precondition | Require the supplied strict lower bound at the boundary. |
| Condition.Residual | `host(x)` | Checked provider precondition | Keep the residual precondition at the checked use. Never assume it globally. |
| AllowedValue.Text | `host("a")` | Closed parameter restrictions | Accept only the permitted text value. |
| AllowedValue.Number | `host(1)` | Closed parameter restrictions | Compare in the specified numeric domain. |
| AllowedValue.Truth | `host(true)` | Closed parameter restrictions | Accept only the permitted truth value. |
| ResultMode.Value | `return move(x)` | ResultBinding owns the result | Return the owned value once. |
| ResultMode.Read | `return p.x` | Borrowed result origin | Return ref readonly when the source may escape byref, otherwise the read place. |
| ResultMode.Mut | `return p.x` | Exclusive result origin | Return ref when legal, otherwise the writable place. |
| External.entry | `read(x)` | mayFail and returns | Translate call-time failure before delivering a task or sequence. |
| External.execution | `await read()` | executionMayFail | Translate execution failure at delivery. |
| External.close | `for (const x of source()) break` | closeMayFail | Keep the close failure path distinct from successful exhaustion. |
| External.retention | `register(cb)` | Retained input and callback rules | Retain the checked inputs through the last permitted callback. |
| CallRule.later | `register(cb)` | Liveness beyond return | Require a retained managed target beyond the call. |
| CallRule.overlapping | `visit(cb)` | Concurrent permission | Allow concurrency only under the supplied overlap permission. |
| CallRule.refusal | `visit(cb)` | Sourced limitation | Report the supplied limitation at the provider use. |
| CallRule.kernel | `launch(kernel)` | Device role, access and feature | Reject device demand with CSHARP_LINK. |

### Local names of described types

Keep the exported CLR spelling for imports, aliases and explicit bindings.
Use a unique legal local name from the assembly index in a type head and
every signature mentioning that type. A reference points to the same
identity under that local name. This also covers exported keywords.
