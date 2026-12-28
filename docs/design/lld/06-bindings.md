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
Inspect evaluated Compile items except prior output. Scope linked sources by project and framework with applicable Using items, language version and effective defines. Read resolved project edges and nearest frameworks from the restored graph. Respect ReferenceOutputAssembly and DisableTransitiveProjectReferences.
Do not execute targets to manufacture missing facts. Use part 7 for stale inputs. Require the pinned SDK and pack for app and suppliers. Check owner array element types.
Fieldless copyable values require public unmanaged non-ref structs. Reject positive arrays of unknown stride.
Check file, declaration and public field defects at the declaration. Have Roslyn bind the exact closed call for generic constraints.
Keep each demand site with its selected binding through adapter creation and inspection in that order. Check each closed ABI at its first use. For `id<int32>(1)` then `id<string>("x")` an incompatible second substitution gives CSHARP_LINK at the second call. Test id<int32>(1) against where T : class too. The SDK binds the implementation with generated types.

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

Apply [shared part 14 §4](https://github.com/tsoniclang/tsonic/blob/189dff20f/spec/current/lld/14-descriptions.md)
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

The earlier synchronous compilation exercised scalar and string arguments,
enum construction, returned metadata and owned array input. This did not
exercise the new P/Invoke rows, physical pointer guarantees, callbacks or
runtime roles. A selected foreign example needs positive and refusal cases
for the actual target ABI, including failure cleanup, before being counted.

## 16. Runtime operations

A checked runtime key is an alternative to an assembly or source link.
Resolve it on the reached external row before looking for any native
file. Require the checked role, exact closed signature, operation facts
and nominal type roles. No path, package identity, prefix or source name
participates. An unknown or inconsistent key is a binding error. No
fallback to native search. Keep ordinary metadata and file checks for
all other links. Use the closed parameter, result and callback layouts
in one adapter chosen before printing. Do not change project references
or inspect a nonexistent assembly to bind an executor operation.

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

On failure.host take the checked kind alternative, the distinct integer,
text or absent code, and message and place. Store this information
once with the raised fault. Preserve it through Text.Snapshot, task
propagation, rethrow and source inspection. Preserve zero and empty text.
Use the actual union tags from the checked program. Reject a code
without a kind as an invalid installation. failure.damaged terminates
outside source failure with the supplied message. Neither operation
falls through. Never classify by exception text or retain thread-local
last errors.

Use the single checked FailurePlan from the installation. Demand the
factory on each reached failure.host adapter through Providers. Never
copy a list of expected kinds from the library. Translate checked wire
ordinal i to the generated union tag for plan.kind(i). Reject an
out-of-range ordinal before invoking the factory. Pass a borrowed
detail built from the checked record and code layouts or an absent
union. Call the selected total factory once with text, place and
detail. Save the owned common report with the fault. Use its text for
the exception message. A failure.detail read returns the report's
optional detail, owned, without consuming the error, invoking the
factory again or changing offered. A fault without a report reads as
absent. Use field positions from shared 24 §2 and the emitted names.
Check a renamed provider, non-source union order, absence, integer
zero, empty string, rethrow, and a real failed service operation.

Bind failure.claim under the same runtime selection rule (§16). Use
the checked mutable input to set the offered field at position 2 on
the saved report itself. For a fault without a saved report the mark
lives directly on the fault. Emit the mark access for a claim even in
a program without a host failure factory. Select exactly one location
per instance. Exclusive access makes an ordinary Boolean sufficient.
Return true exactly on the transition from clear to set. Neither invoke
a handler nor replace the fault. Check a fresh ordinary error, repeated
access, rethrow, preserved host detail and independent equal messages.

## 19. Local endpoint and lease

Bind checked roles on nominal handle and platform owner declarations.
The handle contains one managed reference to a registration. Identity is
that reference. The lease is a platform owner with deterministic Dispose.
Do not use a file descriptor as identity. The program carries neither
an integer registry key nor a second copy of the underlying resource.

Prove the endpoint payload at binding time. Bind io.adopt and io.file
only as free functions. The closed result of io.adopt identifies the
endpoint and its owned input identifies the payload. The closed input
of io.file identifies the lease and its result borrows the payload
from that input. Match these through the receiver and result of each
reachable io.acquire. Keep native resource types off class members. Reject a different
nominal type or a different closed union even when their CLR carriers
are identical. A standard endpoint requires an arm for SafeFileHandle
when its projection is reached. Accept the exact framework Socket and
SafeFileHandle declarations, separately or together. Do not infer a
platform contract from a source name, an interface or IDisposable.
Every transferred descriptor is a socket or a file, including a pipe,
child channel and watcher. No service token reaches this boundary.

Adopt the managed handle once. Retain a single cell for the life of
the resource. Project a direct loan to that cell or a UnionLoan with
the selected source arm. A standard endpoint wraps descriptor 0, 1
or 2 with ownsHandle false. Reject all other numbers. Acquire under
the registration lock while open. Closing seals admission and retires
pending waits. Existing leases can still borrow. Dispose the resource
exactly once after the last lease, outside the lock, even when release
throws. A lease cannot release twice. A later close has no effect.
The ordinary generated owner cleanup covers a failed or cancelled use.
A descriptor projection must preserve its lease for the entire use.

A lease takes a SafeHandle reference under admission. Release it once
before dropping the lease count, even on a failed callback or cancelled
use. Only the checked io.descriptor projection reads the Unix descriptor
from that handle. Its signed 32-bit value is valid through this lease,
never transferred or used to construct another owner. A failed reference
acquisition publishes no lease. The link must prove the payload from
framework metadata and reject an incompatible source declaration.

## 20. Installed CLR members

Import the containing namespace and use its real CLR member. For
example import Math from System and call Math.Sqrt. Use §21 for a
local implementation. Only an archive can supply a foreign symbol.

## 21. Explicit C# source imports

The shared collector in parts 13, 14 and 21 asks Target.sourceEnding()
for the exact suffix .cs. Target.ending() independently supplies .cs
for existing declared providers until their removal. Neither path probes
an adjacent file on a failed reader lookup.

Use the checked Use.source path for a file, and the installed CLR
namespace for an import with null source. Key a file module by its
installation and canonical relative specifier. Group requests before
reading. Two directories with a Tools.cs are distinct. A second alias
of one file keeps one actual CLR type and member identity.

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

Require the source compilation policy below and the shared part 14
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
the project's C# settings and its implicit usings. Only this compilation
allows unsafe. Check bodies, preserve the source file of each public
name and mark its metadata image as raw. A dependency back on the
application would form a cycle. Diagnose it in the raw compilation.
Inspect ordinary source against that reference, never the reverse.
Charge both images to the same budgets. No implicit memory safety proof
is available for a raw operation. Require the author's safety condition
and the checked acknowledgement at a call. For a pointer signature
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
| Mutex<T> | Read of the exact mutex, no escape | A factory capability for the existing cell |
| Guard<T> | ExclusiveGuard, mutable whole guard, no escape | A wait capability on that same live guard |

The four inputs are by-value ref structs. They cannot escape the call.
Their internal constructors accept only the necessary capabilities.
A default capability grants nothing. At the adapter, take a local copy
of the read callback binding and invoke it through its normal dispatch.
Move a job binding into the worker exactly once. Until the native start
claims it the adapter owns cancellation. On a failed start Entry ends
the claimed job. A provider first reserves space for the join and
invokes every join before returning. Borrowed data stays in the checked
managed owner through the join. No borrowed stack reference enters the
worker delegate. Do not recover a closure by adjacency.

A provider class directly deriving from the runtime Owner base is a
noncopyable platform owner with IDisposable cleanup. Use its actual
reader identity for the class, each generic application and each
member. Forward the exact payload representation as a generic argument,
including a type with a release policy. Neither the mutex nor the guard
capability contains the payload. A wait set has no unlock or payload API.
A bound operation uses its normal method link and closed receiver.
The checked parameter bound must agree with the signature conversion.
Use no package or member name to recognize the operation. Exercise
an unrelated source file and different export names, generic owner
and guard inputs, a handoff and a returned failure.

### Evidence on source operations

In an explicit SDK source, a method signature establishes types, modes
and calling convention. A local public runtime definition can additionally
establish a bounded input. Pass `region` with `fresh` or `receiver` and
`guard` with `exclusive` through the ordinary reader fact channel.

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

Register the installed common pointer provider and refer to its
`pointer.Pointer` role only in modules with a pointer signature. Keep
the native element type in the reader's signature. Do not introduce a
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

For an imported layout query, read the generic parameter flags, its
unmanaged marker and the count of constraints together. Expect one
constraint for the unmanaged parameter and zero for an unconstrained
one. Compare counts in the unsigned metadata row domain. Refuse other
constraints before exposing a parameter as `Plain`.

The wrapper requests `common:address`, which provides the platform
pointer role independently of volatile operations. Resolve the role
in a native signature even if an application never spells the pointer
type. Collect no raw file merely for that registration. The installed
test wrapper supplies the same private module. An interface marked
Sendable alone can be moved into a worker. A test of this transfer
consumes the interface in the job, leaving no borrowed receiver.
