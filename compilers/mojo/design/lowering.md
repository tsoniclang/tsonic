# Native providers, error reporting and storage

The [Mojo writer](hld/writer.md) owns all translation from typed bodies.
These sections retain the native contracts for installed libraries,
interfaces to the operating system and process storage. Section numbers
are stable for references in the runtime. The [executor contracts](lowering-tasks.md)
continue this sequence. See [part 2A](hld/02a-alternatives.md) for
alternative representation and recursive value destruction and
[part 3](hld/03-loans-and-releases.md) for ends and origins.

The names of union fields and consuming methods in §30.1 are defined in
[part 2A](hld/02a-alternatives.md#names-of-fields-and-consuming-methods).
Both use the name allocated for the arm in its union.

## 16. Shared native providers (21)

The shared command owns editor paths under part 21 §§8 and 12.
It uses the import names of compatible direct installations in their
installation order, with declarations before source. The target
supplies `mojo` as its name and `.mojo` as the module suffix. It
does not choose an editor package from a target suffix. Check both
application and library creation with no platform installation. Neither `@types/node` nor `undici-types` is a dependency or an exception to section 9, including in linked lock records.

## 20. A selected failure report and the private Rust service (21)

Use the shared failure report of the library contract throughout a program. Request its factory at the sites in the selected writer interface. Close these requests with the other roots. Take the factory from the selected instance. Its result identifies the report. Verify identity before writing any file. Status decoding belongs to the checked reader in the service package. No search by class spelling, assumed type position or path suffix can establish it. Keep private support out of the list of application exports.

Use that record as the type of an error. Every generated routine, handler, pending transfer, cancellation, listener and task answer must agree on the type. The generated fault module names the selected type and calls the checked factory. Do not copy a competing definition from the runtime or rewrite native source. A plain error has null detail. A host failure with no code still owns a detail. Reading that detail copies the immutable value and leaves the error unchanged. Transfer the complete report through handling and replacement. Text and place alone cannot reconstruct it.

Use the ordinary reachable reader and [part 6 §13](hld/06a-boundaries.md#13-selected-archive-calls). Status interpretation stays in that reader. Only the checked failure.host operation constructs a host failure. No operation-specific symbol or status type belongs to this target.

## 21. Text path arguments and owned native handles (21)

Ask the package reader for the actual trait, argument and result identities.
A text path is a Mojo String satisfying the documented PathLike bound.
Two path inputs can use different parameters. Each must be inferable
from an argument that remains present. Leave every other bound to its
own rule. A type called PathLike in a different package proves nothing.

A factory can return an opaque movable value owned by the caller. Describe
the type once where it is defined. Read its methods from the same document
and distinguish a read, a change and a consuming call. The latter transfers
the receiver even on failure. Do not supply an implicit constructor, copy,
field accessor, second close or separate handle table. Use the ordinary
native call and the original source place. See [part 6 §14](hld/06a-boundaries.md#14-path-arguments-and-owned-handles).

A new form in the reader is independent of proof that a call needs no
acknowledgement. Preserve the existing condition and thread defaults
until §6 establishes the relevant facts. A type, name or successful
compilation cannot establish them.

### 21.1. Reading native declarations

A document owns its types and inputs. The table of descriptions
owns its handles. Borrow each record for the scope of a comparison
or while reporting it. Retain only the matching index across a scan,
then borrow from the original collection. No copied document or
handle can stand for an entry in that collection.

## 22. Checked runtime bindings

Use the external contract and the library contract. The shared checker publishes the
operation key in `rules.effects.runtime` and the type role in
`classLayout(type).form.runtime`. The declaration still has its own
identity. A spelling, module prefix, path or package never selects the
operation. Keep the order of first use for every kind of provider.

1. The command asks the native package reader only about declarations
   without a runtime role. Never look up a companion file for a role.
2. Selection binds each reached operation once, directly to a checked
   runtime operation or to the ordinary provided link. Refuse a second
   provider, unknown role or missing implementation at the source use.
   A runtime operation has no fictitious provider module, conversion
   offset or callback trait. Use the same selection for calls through
   values and for direct calls.
3. Use the selected operation's requirements when computing whether
   the caller needs a loop and whether the native call can raise.
   Supply arguments in the evaluated order. A runtime operation and
   an ordinary native call cannot both convert or consume an input.
   Keep closed nominal types distinct in the program even if two
   declarations have the same machine layout.
4. Build typed expressions and types. Use the existing import manager.
   Resolve `target.linux` as `CompilationTarget.is_linux()` on the
   selected CPU target. No library state, hidden argument or failure
   belongs to this query. The shared selector owns inactive uses.

### 22.1. Raw addresses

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
- `pointer.heapAllocate` validates the count times the closed stride
  before storage is acquired. Use the aligned empty sentinel for zero
  bytes. A positive allocation uses unsafe_alloc. That allocator aborts
  on exhaustion. A size error must precede it. `pointer.freeBlock` uses
  the paired unsafe_free once only on a positive allocation.
- `pointer.copyPrefix` uses unsafe_memcpy once on the live disjoint
  initialized prefix. Zero count touches no memory. Do not scale an
  element count twice. Keep these four bounded forms within A-2327.

Check independent names for a role, identical names without a role,
duplicate provision, unavailable roles, function values, the inactive
OS branch, signed offsets, empty storage, aliased write input, fixed
aggregates and unsupported layouts. Check resulting Mojo and the
shared command together. A successful source read is insufficient.


### 22.1.1. Change the element type of an address (21)

Only the checked `pointer.cast` method selects this conversion. Use
the element type of its closed result `Pointer<U>`. Evaluate the read
receiver once. Apply Mojo's `unsafe_bitcast` with that element type,
without a load, store, copy of the element, integer or change of origin.

Mojo 1.3 declares this operation with no access to the origin. Its
result retains the address space and origin. Therefore the conversion
itself needs no claim of size, alignment or initialization, including
at the end of storage. It grants no access. Each later operation still
requires its own [the storage contract](../../../libs/packages/memory/design/LLD.md)
acknowledgement and facts for the new element type. Free only through
the original allocation contract. Check a round trip, a changed
element stride and conversion without access at the end of storage.

### 22.1.2. The first address of a slice

For the library and memory contracts select `pointer.address` by its checked
role. Use the supplied span once. Its `unsafe_ptr` already includes
the offset, even at the end. Never take the address of the span
itself, index it, copy elements or make an exclusive loan for a read.

Convert the returned pointer to §22.1's untracked representation.
Mojo 1.3 requires equal mutability on both sides of `unsafe_origin_cast`.
For a read span only, use `unsafe_mut_cast` on the raw pointer before
that conversion. This changes the carrier. It gives no permission to
write. A mutable span needs only the origin conversion. The caller
acknowledges lifetime, stability, access and bounds. No use may write
through a read address, including after a cast or onward transfer.
Empty and one-past pointers cannot be dereferenced.

Check both modes at nonzero offsets, a write visible through the
original storage, an empty suffix and both missing acknowledgements.

### 22.2. Local platform operations in the output

A runtime role may need a statement before its value. Build an ordinary
typed routine in the calling module, once per closed external. The
module's binding table decides names. Use the same call on the path
through a function value. Keep the selection and requirements of §22.
The routine receives already evaluated arguments. Pass the current
loop only to operations needing the executor.

For §22.1 allocation, free and prefix copy, take the element type from
the closed Pointer. Ignore an empty count or zero element size before
any access. For positive allocation check the count against the
largest signed native byte count divided by the element size. A
size failure is a Tsonic failure at the call. Copy and free are
nonthrowing. Their caller already guarantees valid allocations of
the same element type large enough for that count. The byte bound
therefore holds for those prefixes too.

For `diagnostics.stack` collect the target's own Error trace at this
operation. Return its complete text or an empty string when disabled.
For `loop.idle` use the common counter in §34.4. Return cumulative
nanoseconds as Int64. Never sum per-task clocks or reset a measurement.

Check all six service-independent platform modules in one Release
application. Use two distinct allocations with finally cleanup,
a displacement, an element type round trip and a one-element copy.
Check the target flag, all numeric results and the local operations.

### 22.3. The executor's shared slot

Use the executor state store already used by native libraries. Allocate
a distinct state index for each reached `loop.slot` payload type under
the library contract. Intern it with the other state requests in a namespace that
cannot be a module name. Constants precede these slots and the callback
table follows them. One program can have many executors. No executor's
state is reachable through another executor's slot.

Store a typed optional of an optional shared owner. An empty outer
value has never succeeded. A present outer value with an empty inner
value means initialization is running. A present owner is the published
value. Test in this order. On a first call mark initialization, invoke
the ordinary owned factory synchronously and store one shared owner.
Release the factory on every route including a hit and a recursive
call. A recursive call fails without clearing the original attempt.
A failed attempt clears its own mark. Never keep a borrow of the
executor over user code. Look up the typed cell again afterwards.
Return a fresh strong claim each time.

Use the ordinary automatic last-owner end for state held in a native
executor block. A state needing an explicit or failing end needs
the corresponding executor shutdown action before its block goes
away. Never silently discard that end. Check a hit with a different
factory, independent nominal types, recursive initialization, retry
after a failure and an owner still present after a wait.

### 22.4. A stored owner with its own last-owner action

A slot takes one claim. When Mojo can release that claim itself,
keep §22.3 unchanged. For a claim with a planned end, generate a
movable slot value for the closed type. Its single field is the
ordinary checked Optional of the shared owner. Carry the payload
origins as in §32.3.1. The executor holds an Optional of this slot.
Absence means unused. A slot with no owner is the initialization
marker. A slot with an owner is ready.

Install the marker before invoking the factory. Replace the whole
marker with the completed slot only after the fresh owner exists.
On failure remove the marker. Neither operation assigns over an
unreleased owner. Read the owner through the checked field and use
the same shared copy as a direct hit. A structurally identical
nominal type has a separate slot and last-owner action.

For §32.2 the generated destructor takes the owner if present and
runs its existing nonthrowing end. Consume the empty field through
the native checked empty operation. This uses the executor's
ordinary block destruction order. An end that can fail or requires
the executor must instead run before the executor goes away, as
§22.3 requires. Never substitute the nonthrowing form for it.

Check a throwing first factory, retry, reuse and final release with
an observable nonthrowing drop. Check the installed terminal token
and repeat the §22.3 cases with an ordinary payload.

### 22.5. End an executor claim while the executor is live

Use the same slot as §22.4 for the strong handle of §32.3. Its
destructor consumes only an empty item. The generated executor end
owns the release of every initialized claim on both exits. Emit this
end alongside the loop constructor only when a selected slot requires
it. The program exit gives it the loop and any incoming failure.
The common driver has already finished dispatch before the program
retires its storage.

Visit each distinct slot requiring this end once, in reverse slot
number order. If the slot was never filled, leave an empty marker.
If ready, take the claim into a local first. The empty slot now blocks
reentry during and after release. No reference into loop storage
crosses the release call. A release may still use a slot that has
yet to retire. Even a first initialization there will be visited.
Do not invoke user factories just to end a slot.

Apply the ordinary release plan to each taken owner. Keep the incoming
failure unless a later release fails. Continue with the remaining
slots in either case. Hand the loop and the last failure, if any,
to the normal program end exactly once. The remaining empty markers
have no action on the payload. Ordinary automatically released claims
retain the native block lifetime of §§22.3–4.

Check a release that needs the loop, two failing ends, unused and
reentered slots, an incoming failure, and both success and failure
of a one-turn main with the installed common driver.

## 23. System calls from checked archive declarations

### 23.1. A call to the checked symbol

Use a distinct selected archive binding for the reached external.
Require the link verified under [part 6 §13](hld/06a-boundaries.md#13-selected-archive-calls).
A runtime operation and a named module binding cannot supply this call.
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

### 23.2. The shared command and damaged installations

Consume the archive identity and symbol supplied by shared part 21 §6
for the checked declaration. Never open a local companion file or use
a module binding to satisfy a missing archive. Pass each verified path
once to the Mojo driver as a separate -Xlinker argument. Use the normal
argument quoting for the whole command. A missing selection stops at
the original use. Leave applications without an archive unchanged.

Use the checked failure.damaged role for the reader's explicit stop.
Also use this stop when an argument count disagrees with a span length.
The ordinary std.os.abort overload taking a String reports the reason
and traps on the CPU. Never raise a catchable error or substitute a
default value. This call terminates and cannot acquire a failure handler
even when called through a function value. Check a corrupted count and
a reader rejection inside a catch. Neither may reach the catch body.


## 24. A common failure report

### 24.1. Selecting the factory

Use shared part 21 §§5–6 and the selected writer interface. The installed runtime supplies
its private import and export. Resolve that import from its wrapper
with the ordinary provider request. Accept only the exact private
export at that resolved package instance and module. A public export,
a name match elsewhere or the first matching class proves nothing.
Keep the requested source out of application exports.

Build a local Providers table in one routine. Register the failure
factory, executor and idle adapter there in that order. Expose the
completed table for selection by read loan only. Keep the failure
request numbers separate from the executor and idle requests.

Before selection, register the resolved instance with Providers at
each external adapter that can introduce a failure, including
`failure.host`. Consult delayed failure or close facts only for results
that have that work. Use BodyList to register the constructor operation
of a source Error. Selection alone activates those requests. Read each
reached use by request number and check identity again. Report a missing
or incompatible provider and a dependency cycle at the requesting use,
preserving the ordered path. An unreached provider adds no output code.

Require an ordinary, nonfailing, receiverless function taking two read
strings and one read optional detail and returning an owned record.
Check the actual field types, access and order. The record contains
immutable text and place, a mutable offered flag and the same immutable
optional detail. Its payload has an immutable closed kind and an immutable
code with exactly the alternatives int32, string and null. Every kind
is a distinct closed empty value. Resolve ordinals only from the
matching checked description. Never equate their order with an internal
tag number. The selected source supplies construction to all users.
Keep the ordinary report without detail distinct from a present Other
with a null code.

Check an unused request, private and public names that coincide,
a second package, a failing factory, wrong field mutability, a missing
code case, an accidental cycle and two callers of the same implementation.

### 24.2. The runtime type and constructors

Use the result of the selected report factory as Failure in every module
of the program, including the runtime. In the emitted project supply
the fault module as a typed tree. Its Failure binding names that one
result. Never patch an installed file. The command must not then copy
a second fault module to the same path. Keep a single source of truth
for the output file list. Preserve the existing runtime entry names
for operations with a static source position. Convert that position
to owned text when making the report. Never convert a dynamic place
to a literal. A plain error calls the factory with absent detail. Use
the same factory for the two-input constructor used inside the runtime.
A handler moves the existing report, including its offered flag.

Write the host operation as a typed function accepting the original
four arguments in order and raising that same report. Validate the
optional kind, require absence of a code if the kind is absent, and
preserve the distinction between absence, integer zero and empty text.
Use the checked host description's member order, the same ordered
member query used by the supplier. Construct the selected nominal arm
through the ordinary union operation. Never take the internal tag for
an ordinal. Copy the borrowed code before the call returns. Invalid
answers stop under §23.2. The function cannot return normally.
The outer handler already receives the program's report. Do not turn
it into a second native error or replace the original place.

Check a plain error, a typed detail with no code, both code alternatives,
a mismatched kind and code, an invalid ordinal, a caught and rethrown
failure and an uncaught failure. Check a fixed result, a reply held
under a ticket and a failed call against the same selected archive.

### 24.3. Native errors and host kinds

Use one binding for all overloads of a generated function. Declare
it once before printing the bodies. Only identical binding ids share
a name. Unrelated functions with the same spelling stay distinct.

An external call may raise the report itself. Return it by transfer.
For any other movable, destructible error, use its text when the type
can write itself. Otherwise use the native name of its type. Select
between the two at native compile time. Pass the message and source
place to the ordinary factory. Use a typed conjunction for the two
requirements. Keep this translation out of calls to the host raise.

Decode an ordinal in a separate total function from an unsigned
integer to the checked kind union. It returns one nominal arm or
stops on an unknown ordinal. The raise path then has one place to
copy the native code and build the optional detail. A missing kind
takes the separate checked path of §24.2.

Check a forwarded report and both native forms. Verify that the
generated module exposes both overloads under the same name, and
that an unrelated binding cannot join them.

### 24.4. Installed command

Use the shared failure plan from part 21 §6 and the selected writer interface. The
command borrows plan.failure for selection and output. A direct caller
supplies the same checked object with the output options. An absent
plan registers no provider. Resolve no export, shape or kind order in
the writer. Use the plan's factory for registration, its report and
detail ids for construction, and kind(i) for ordinal i below count().
Only reached requests activate the fault module. Check that the reached
provider agrees with the plan before emitting the first file.

Select the program once. Use that selection for the checked archive
requests in §23.2 and for output. If the shared command refuses an
archive or the installation, do not emit a build command. Test the
installed wrapper with the service fixture, including an unused symbol,
a missing archive and a private factory with the wrong module.

### 24.5. Reading a host detail in the executor

A read of `failure.detail` needs the checked report even when no
selected function creates a new error. Request its factory for
that operation. Refuse an unbound read just as for `failure.host`.
The shared plan checks that the read returns the same optional
nominal type as the report's immutable detail field.

Copy that field once from the supplied error. Keep the optional
value intact, including an absent detail and a present detail
with no native code. Never reconstruct the detail from text or
consume the error. The broker may inspect it and then throw the
same error. Check an absent detail on a plain error and inspect
one produced by the service twice across a rethrow.

### 24.6. Claim an owned failure before the first offer

For the checked `failure.claim` role select the report factory as for
`failure.detail`. Generate one ordinary local routine with the checked
mutable argument. Read the report's `offered` field. Return false if set.
Otherwise set it and return true. The checkout and update take place
during one exclusive call with no failure, listener, copy or new task.
Neither the text, location nor optional detail changes. No atomic
operation is needed. The common owner dispatches listeners only after
the exclusive call returns.

Check two claims on the same report through a rethrow. The first
succeeds, the second does not, and the message and detail survive.

## 27. Output system (21, 27)

The native command builds for its machine. Resolve the output system
once in configure. Supply linux for Linux x64, macos for Darwin arm64
to the shared plan before collection. An unsupported build machine
cannot supply an archive. Never guess its system. The command uses the
same plan for native name collection and for the archive table. The
shared question chooses active names before the reader sees them.
Keep the ordinary target query in generated code. Do not repeat the
branch analysis in the writer.

Exercise a missing native name on the inactive side, and its rejection
on the active side. Build the installed command with the runtime wrapper
and an actual package for its private report. Compare the bytes of
copied runtime files. When the plan activates a generated fault module,
check that its report refers to the selected type and that there is
only one such file.

## 28. Text ranges and foreign bytes (19, 20)

Use a typed byte range expression containing the string, the first
byte and the exclusive limit. Print `text[byte=first:limit]`. The
result borrows from the string. Only emit this access inside a
checked range operation. It receives the original arguments once
in source order. A Position comes from a character boundary of its
text, including its end. Require equal text for the start and then
for the optional end. Only after both checks compare offsets and
raise the ordinary order error at the original source location for
a reversed range. A suffix uses the byte count of the receiver as
its limit. Build the owned result directly from the borrowed range.
Never form a pointer or assume a foreign offset is a boundary.

For `string.fromBytes` take a read span for the duration of the
call, with the actual origin. Construct `String(from_utf8=bytes)`
once and return it as present. Catch only the decoding error and
return absence. No text may retain a mutable byte source. A borrowed
decode needs a read result and shared evidence that the bytes stay
live and unchanged until its last use. The ordinary operation returns
an owned optional string. Its backing can change immediately.

Generate each helper at most once per module and only on demand.
Use existing position and fault entries for the same checks as
other text operations. Test empty and multibyte ranges, an equal
copy, a foreign end before the start, reversed positions, valid and
invalid UTF-8, and mutation of the original bytes after conversion.

## 31. Process storage

The shared compiler checks the factory and the two transfer bounds
under shared LLD 16, Process storage. A selected `process.slot` needs
one strongly owned value per closed type across all executors. Its
lifetime extends beyond shutdown of any individual executor. Never
supply this with an executor cell, thread-local value or private
global address. In Mojo 1.3 an immutable global constant cannot hold
a mutable, fallibly initialized owner. Reject this selected role in
link selection at its use site before emitting files. An unused
declaration has no effect. Only the checked declaration identifies
the role. Signal handling belongs to the service.

## 32. Shared owners and weak observers (13, 14)

### 32.1. A value with native destruction

Decide once from the closed payload type for both `Shared<T>` and
`Weak<T>`. If the payload needs no planned end or explicit storage
release, use `std.memory.ArcPointer[T]` and
`std.memory.arc_pointer.WeakPointer[T]`. This includes values of
ordinary classes and strings. An observed owner still ends at the
point chosen by the shared release plan. A copy acquires a strong
reference. Moving transfers one. A copied weak observer never keeps
the value alive.

Move the input into the native constructor once. Read the payload
through `ptr()`, whose immutable origin comes from the owner. This
operation cannot give the caller a right to change the payload. A
separate atomic or lock inside it retains its own access rules.
Construct the weak pointer with the named `downgrade` input. Use
`try_upgrade` directly for the optional strong result. Its atomic
compare and exchange cannot raise a zero strong count. There is no
check of the count followed by a separate increment in the writer.
Native destruction at the last owner releases the payload. Storage
stays with the observers until the last one ends.

Check a read through a copy, a successful upgrade that outlives the
original, repeated attempts after the last owner, and an observer
returned from a different function. Check that generated code for
these operations does not import the runtime's raw counter or access
a private member of the standard library.

### 32.2. Explicit end without failure or an executor

Use the same native strong and weak pointers for a payload with a
standalone consuming release method that cannot fail and needs no
executor. At an owner end pass that method to `ArcPointer.deinit_with`.
The public operation consumes one strong pointer. It calls the method
with the payload exactly when that strong pointer is the last. The
method already owns the hook and field order. No load of a count,
manual increment or separate storage release belongs in the writer.

Use the same call inside the checked release of a surrounding value.
A method requiring another argument, a traversal or an error channel
does not meet this callback signature. Do not discard the method's
result or supply a fresh executor to adapt it.

Check an observable nonthrowing drop with more than one strong owner,
a surviving weak pointer and an upgrade both before and after release.

### 32.3. An end that can fail or needs the current executor

For a nonrecursive structure with an explicit end outside §32.2,
generate one cell and one strong handle per closed payload. Store
an atomic UInt64 count and an Optional of that payload together
in the cell. Allocate it once with ArcPointer. The strong handle
owns one such pointer. The weak observer is a pointer to that same
cell with no claim on the payload. Native pointer ownership keeps
the cell alive during each operation, even after the payload leaves.
The cell's destructor consumes the empty optional. The strong handle
requires an explicit end.

1. Construction transfers the initialized payload and starts the
   count at one. Moving a handle transfers a claim. Downgrading copies
   only the pointer to the cell. Read through the immutable pointer
   while the caller holds a strong claim.
2. A copy and a weak upgrade use the same operation. Load the count.
   Return false at zero. Stop on the maximum before adding. Otherwise
   compare and exchange the observed value for its successor. Retry
   with the observed value returned on a miss. Only success creates
   another strong handle. A failed upgrade returns absence. A failed
   acquisition from a live strong handle signals a broken invariant.
3. Each consuming end subtracts one exactly once. Only the transition
   from one to zero takes the payload. Use the public atomic
   operations with sequential consistency. Zero cannot be raised
   again. The count protects the lifetime, never writes to the value.
4. End the moved payload with the original release plan and executor.
   Its cell is already empty. A failure travels out on the normal
   failure route, without a second end. A surrounding work list
   consuming a handle uses the same method. A recursive group needs
   its own traversal and cannot be treated as a standalone callback.

Check a copy, an upgrade holding the last claim, expiration after
failure, a cleanup that uses the executor and survival of an observer
past the cell's last payload. Use only public library operations.

### 32.3.1. Origin parameters in a shared cell

Apply the ordinary field layout of the payload to both the cell
and its strong handle. If the payload names read or mutable origins,
declare the corresponding parameters in the same order on both.
Use those parameters for the optional item, the pointer in the
handle and the initializing argument. This includes an owned job
with a callable field, even when the job borrows no user data.
Mojo disallows a wildcard origin in a stored field.

At each use, specialize both names with the enclosing field's
parameters or the ordinary function origins. Weak handles, upgrades,
copies and final releases use the very same cell. Leave payloads
without such fields unparameterized. Check both forms and a callback
inside a shared owner held by another record.
