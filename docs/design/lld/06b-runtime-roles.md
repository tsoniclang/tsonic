# 6B. Runtime bindings

## 1. Resolution

Use the role published by the shared compiler under parts 14 §4 and
16 §5. The checked declaration and its closed application determine
the input and result types, effects, origins and safety condition.
Renaming, relocating or reexporting a declaration leaves these intact.

* `command/links.ts` collects native files and reads Rust declarations
  only for operations and external types without a role.
* `src/selection/links.ts` selects one provider per demanded external
  application in first-use order. The role owns that application. An
  explicit provider for the same application conflicts. Use the same
  decision for the command and the programmatic API.
* `src/selection/structs.ts` selects the native representation for each
  checked type role. Keep the closed type arguments and the nominal
  identity used by Program. No marker, path or name grants a role.
* `src/emit/adapters/foreign.ts` uses the ordinary external routine
  signature for both providers. `src/emit/adapters/runtime.ts` builds
  the runtime body from its closed parameters, element type when needed
  and failure site. Use the same failure edge as a call to that
  declaration. Refuse an unavailable role at the declaration, without
  falling through to a file search or an unchecked conversion.
* `src/tree/expression.ts` carries that operation. `src/printer/code.ts`
  dispatches to `src/printer/runtime.ts` for its expression. Keep
  foreign error conversion in `src/printer/foreign.ts`. Isolate raw
  operations with the same private module boundary as native calls.

`target.linux` reads the Rust compilation target with
`cfg!(target_os = "linux")`. Part 13 owns selection before demand.
`diagnostics.stack` converts the target's forced standard backtrace
directly to Text. Keep all frames in the target's own format.

## 2. Explicit addresses

Use `core::ptr::NonNull<T>` for `pointer.Pointer`. It preserves
provenance, copies independently of T and is neither Send nor Sync.
Only the address operations below need this representation. Keep the
ordinary list, allocator policy and ownership protocol in source.

| Role | Rust operation and proof |
| --- | --- |
| pointer.address | Use NonNull::from on the actual read or mutable slice, then cast to its element pointer. Preserve the offset and the aligned non-null empty address. A read view gives no write permission through the pointer, casts or forwarded views. Keep the source alive and stable throughout use. |
| pointer.view | Build a raw read slice with the initialized count and the checked origin. |
| pointer.edit | Displace by the checked element start and form a raw writable slice of the requested count. Preserve the original pointer field. |
| pointer.heapAllocate | Compute `Layout::array::<T>` before calling the global allocator. Return an aligned dangling value for zero bytes. Map an impossible extent or null allocation to program failure. |
| pointer.freeBlock | Reconstruct the same layout from the exact original count. Skip a zero-byte block. The caller returns the live allocation once. |
| pointer.copyPrefix | Use a non-overlapping element copy over the initialized disjoint prefix. Both ranges have the same T. |
| pointer.offset | Use element displacement with provenance, including negative offsets and one past. Zero-sized elements keep their address. |
| pointer.read | Read a complete initialized Plain value from the live aligned address. |
| pointer.write | Obtain the entire new Plain value before the raw write. Never read the destination as part of replacement. |

In `src/selection/arguments.ts`, the selected representation proves
PartialEq and Clone for this handle independently of T. Keep the
ordinary bounds and retention checks on every user of that handle.
Record only the exact sites under row 24 in `test/architecture/approved.tsv`.

Only the checked source condition authorizes the raw caller operations.
Use a local safety argument for allocation. Limit every Rust unsafe
block to the operation that requires it. Preserve the checked call
origin and exclusive access when turning a returned slice into a loan.

## 3. Evidence

`test/selection/runtime.test.mjs` uses renamed declarations, missing
and conflicting providers, and ordinary declarations with the same
spelling. Check closed methods, explicit caller conditions, the
absence of file requirements and the emitted native target. Test
allocation, prefix transfer, displacement in both directions, an
empty block, aliased replacement, both slice bridges and failure on
an impossible layout. Check that a pointer cannot cross threads.

## 4. Publication of native declarations

For ordinary native bindings the reader must finish dependency selection
before publishing any module. In `libraries/shapes.ts` generate one
declaration and one storage field per projected wrapper identity within
a crate. In `libraries/describe.ts` retain that home when requests grow.
All other modules refer to the same declaration. In `libraries/links.ts`
retain the public path of a checked forwarded type separately from its
definition. A reexport neither clones a declaration nor makes a private
module importable.

In `command/describe.ts` propagate omitted requirements along the
checked type dependencies before publishing references. A member that
requires an omitted trait gets an omission with the original reason.
Keep its owner and the other usable members. Never publish a reference
to an omission or let the absence of a required member change a type's
storage. Keep unrelated declarations intact. Test two modules using the
same wrapper, a required trait with an unrepresentable input and a
reexport whose defining module is private in the standard library.
`libraries/forms.ts` recognizes the canonical standard I/O error in its
defining crate as well as its public path.

For program failure requests `src/selection/report.ts` creates one
local request set and walks only operations reachable in each verified
body. `src/selection/exports.ts` gives this set to shared selection.
The selected uses alone decide whether to include the report.

## 5. Process storage

Select `process.slot` by the checked role of part 16, Process storage.
The closed payload type identifies one generated local static OnceLock of
the concurrent shared owner. External aliases for that same type use the
same definition in the root module. Never use the name of the declaration
or the executor for identity.

A hit clones the published owner. For a miss, serialize initialization
with a mutex, check again after waiting and detect recursive entry on the
initializing thread before waiting. Run the synchronous factory on that
thread. Publish a strong owner only on success. A failed call leaves the
slot empty for a waiter. Clear the recursion mark and release the lock
before ending the factory. Consume each factory once through the normal
callable release, including a hit and a recursive failure. A later release
error wins. Never carry a mutex guard across a suspension.

Use the normal function invocation and shared allocation forms. Keep the
process owner across executor shutdown. Check simultaneous first use,
distinct types and aliases, unused factories, recursion, failed creation
and retry, release failure and repeated executors. The compiler owns the
two required transfer bounds.

## 6. Change of pointer element

For the checked pointer.cast binding, use the closed element of the
result Pointer and emit the safe NonNull cast on the receiver. There is
no pointer arithmetic, load, allocation or runtime type test. Preserve
the address, provenance and restrictions of the original pointer. The
caller must establish validity and alignment for each subsequent unsafe
access. Check a cast in both directions and an unrelated method of the
same spelling. Shared enforces the Plain bounds.

## 7. Endpoint storage and leases

For Rust, shared part 14 has one owned payload, std::fs::File. A socket,
pipe and the reader of a signal subscription all arrive as File. The
owner of a signal subscription restores its disposition with a separate
fallible operation. No lease restores it. A borrowed standard descriptor
is a different case inside a registration and can never supply a File.

In selection/structs bind one nominal endpoint and one nominal lease to
the roles io.endpoint and io.lease. Check the native identity of the
owned input to io.adopt and of the loan from io.file against the class
links. Reject an unrelated file, another role identity, a payload union
or a user link replacing a runtime role. The role selects the operation
regardless of the spelling of the declaration.

Keep the two payload operations as free platform functions. io.adopt
takes an owned File and returns Endpoint. io.file takes a read Lease
and returns a loan of File with that input as its only origin. No
constructor or member of either portable handle exposes a native
payload. Both functions use their ordinary input at position zero.

In emit/types/struct and printer/module write the selected storage once
in the types module. An endpoint copies an Arc to a Mutex containing the
optional open payload. Equality is Arc identity. The payload is an Arc
to File or a borrowed standard number. A lease owns a copy of that
payload through the usual native owner path. The types need neither
a new runtime file nor an unchecked access.

Use emit/adapters/runtime and printer/runtime for these operations.

- io.adopt moves the owned File into the inner Arc. io.standard accepts
  only 0, 1 or 2. Both create a fresh open registration.
- io.acquire locks only for the check and clone. A retired registration
  fails. io.close takes the payload under the same lock, fails on a
  second close and releases the claim outside the lock.
- io.file borrows the File held by a lease or fails for a standard
  stream. io.descriptor uses AsRawFd on that File or returns the borrowed
  number. It transfers no ownership. The last claim releases the File
  through normal Rust destruction. As with other File owners, destructor
  errors cannot be observed. A borrowed number is never closed.

Keep polling, wakeup and task lifetime accounting out of these operations.
Exercise acquire across close, duplicate close, two copies, last release,
standard numbers, a renamed role and rejection of a substituted payload.
Compile the five endpoint filesystem operations together. In
test/selection/runtime.test.mjs check both free functions with renamed
inputs and symbols. Exercise the address of an offset read view in
addition to the writable path, with no intermediate owned buffer.

## 8. Executor storage and idle time

Select loop.slot and loop.idle by the checked roles of shared part 16.
In emit/adapters/runtime.ts and tree use one slot selection for the two
scopes. Key it by closed payload type and scope. Aliases of that pair
forward their factories to one routine. Keep §5's process storage.
An executor slot accepts the shared representation selected for its
payload, local or concurrent. A concurrent payload does not change the
scope.

In printer/runtime.ts use one thread-local optional owner for each
executor slot. The runtime admits at most one active executor on a
thread. Require that executor before lookup. On a miss, set the recursion
guard only during the synchronous call. No borrow of the cell spans user
code. On success install one wait::at_end action, publish the owner and
return a clone. On failure leave the cell empty for retry. At shutdown
take the owner out before calling its checked release. A later executor
on this thread starts with an empty slot. Apply the same factory end
rule as §5 on every path. Do not install an end action on a hit.

With the installed broker use part 7 §10. Carry the selected routine
path and its failure form on the root in tree/tree.ts. Emit a normal
zero-input call in emit/adapters/runtime.ts. Propagate its failure and
return the broker's int64 nanoseconds directly. Only in the in-memory
runtime without a broker use wait::idle_time on the active executor
and saturate at the int64 upper bound. No second clock. Exercise the
installed role under an alias in test/command/host-graph.test.mjs and
keep test/selection/runtime.test.mjs for the in-memory path.
Check aliases, distinct closed types, simultaneous process and executor
owners, recursion, retry, factory release, fresh executors and idle
observation. Build the stack observation in the same consumer.

### Installed executable

For part 5 §14 the generated owner replaces start::require and
wait::at_end for loop.slot. The owner keeps a thread-local optional
stack of release functions. Only a successful first initialization
registers one. Pop before invoking, allow a new slot from an end,
continue after a failed end, and clear the active scope last. No task,
wait or scheduling decision belongs to this stack. Other scopes and
the distinct process owner retain their existing behavior.

## 9. Failure detail

The checked failure.detail operation reads the optional host detail
field of the selected report. Check the result payload against the
exact detail identity of the failure plan in project/emission.ts.
Without the matching provider refuse the link. Use the supplied
implicit copy of the detail in emit/adapters/runtime.ts and
printer/runtime.ts. Do not reconstruct an error from its text or
code. Exercise the projection with the common broker and reject an
unrelated payload.

## 10. Claiming one report

Bind the checked failure.claim role in emit/adapters/runtime.ts and
printer/runtime.ts. Its input is the caller's exclusive loan of the
caught Error. Return the negated previous value of the report's
`offered` field and set that same field to true before any listener
runs. Use std::mem::replace on the bool. No other field changes. Do
not copy or reconstruct the report or give the mark a separate owner.
Check the first and second claim, the retained text and host detail,
and failure while offering in an installed program.
