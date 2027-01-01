# Mojo platform operations

## Text units

In `src/text.ts`, pair each native text declaration with a private
ordinary function for mandatory evaluation. Count UTF-8 bytes.
Walk scalars in the private functions. At runtime check the endpoints
without scanning the prefix. Follow the [text boundary contract](../../../../docs/language/BOUNDARIES.md#text-operations-during-evaluation)
for valid ranges, absence and both fault texts.

Use the byte length and continuation bits for boundaries. Raise
`Failure` before taking a span or constructing an invalid scalar.

## 1. First users

Only a common operation or a compiler provision can call this package.
Use the checked source at the demand site. Keep this package independent
of common. Pin its current version and use the private platform: prefix
for the Mojo target. Never accept a historical binding as a request.

## 2. Scalar math

[Public values §2](../../../common/design/LLD-public-values.md#2-jsmath) supplies
the caller. Use the corresponding float64 functions from the installed
std.math in src/math.ts. For atan2 preserve the argument order y, x.
One scalar result is returned without retention or a callback. Preserve
nonfinite results. A domain outside the real numbers requires a NaN
result, never an unchecked call or a caller obligation.

Import the 21 scalar operations from std.math under local names. At
the platform function call the selected overload with float64 inputs
and result. Acknowledge its residual condition in unsafe here. The
caller of platform:math has no additional obligation. The external contract
admits these pure operations on any thread from the pinned Mojo 1.3.0
CPU evidence. A single Float64 is the width-one case. These paths take
no address or callback and retain no state. Require the reader's actual
projection, including any remaining failure or reentry facts.

For the sources in `std/math/math.mojo` check sqrt at 215, cbrt at
2273, exp at 523, log at 891, log2 at 945, log10 at 2160, sin at
1836, cos at 1799, tan at 1873, asin at 1657, acos at 1580, atan at
1728, atan2 at 1762, sinh at 2072, cosh at 2002, tanh at 1084, acosh
at 1905, asinh at 1936, atanh at 1968, expm1 at 2126 and log1p at
2191. Check their callees on the same path. These facts do not cover
vectors, device operations or another installation version. Check
every result and include the argument order of atan2 and domain errors.
The only random source is in common, Public values §3. No random
operation belongs to this module.

## 3. Direct observations and file operations

| Demand | Mojo 1.3.0 operation | Rule |
| --- | --- | --- |
| system/host.linux | checked runtime role `target.linux` | The selected CPU target determines the OS. |
| os.targetArchitecture | std.sys.info.CompilationTarget.is_x86 | On the supported x86-64 and AArch64 hosts return x86_64 or aarch64. The common layer owns public spelling. |
| process.programArguments | service:process.programArguments | Return the launch arguments in order including argument zero. |
| process.changeDirectory | service:process.changeDirectory | Use the validated path once and preserve failure. |
| process.abortProgram | service:process.abortProgram | End the process abnormally. Never return. |
| process.finishProgram | service:process.finishProgram | Pass the signed exit status after event delivery. Never return. |
| process.identityNumber | service:process.identityNumber | Preserve both selectors and all 32 unsigned bits. |
| fs.createDirectory | std.os.mkdir | One component and one attempt with the supplied mode. Never precheck existence. |
| fs.removeFile | std.os.unlink | The library calls unlink. It cannot remove a directory. |
| fs.removeFolder | std.os.rmdir | Remove an empty directory only. |
| fs.createLink | std.os.symlink or std.os.link | Existing target first and new name second. |

Use the private selected modules with the same names as the contract
files. All paths have passed common validation. The platform borrows
strings only to call the named operation. Never retain a caller buffer.
Propagate IOError at its origin. Map its available kind and use an
absent code when the API exposes none. No caller may infer a numeric
code from text. No catch and retry through another provider. Keep the
standard evidence and three build modes open until reviewed.

The zero-argument linux observation is total, nonreentrant and valid
on any thread. Use the selected target before resolving inactive names.
A matching function name has no effect without its checked role.
The OS plus architecture pair is the target, independent of the kernel
name. Do not implement the processor allowance with num_logical_cores.
The system thread count does not account for affinity. Do not use the
fixed-buffer cwd or the unprotected environment pointer. Clock readings
require signed nanoseconds and checked failure. Host requests use the
common service review. No package here imports common, carries a
machine-local pointer or declares an unchecked system call.

For the joint run include an empty argument, quoted paths, both hosts,
existing directories, hard and symbolic links, directories passed to
unlink, nonempty directories passed to rmdir, denied operations, a
failed directory change and both termination forms in child processes.

### 3.1. Path operations and terminal detection

Keep direct imports from `std.os` on the program thread. The four
`platform:fs` operations in the table bind to `src/native/fs.mojo`.
They may run in a pool job. Borrow the paths for one synchronous call
on the current thread. No input escapes. Pass through the typed
`IOError` and never reenter the program. The caller owes no unsafe
acknowledgement.

In Mojo 1.3.0, `std/os/os.mojo` lines 384, 408, 448, 483 and 544
accept path arguments through PathLike. Select the ordinary String
form. The call uses a local path string and its C string view only
during the synchronous operation. Nothing retains a pointer, writes
to the input or calls back. Keep the IOError result path, one
attempt and the public order for link arguments. Supply the mode
explicitly to mkdir by widening UInt32 to Int on supported CPUs.

Import `isatty` directly in `process/native` and keep the unsafe
acknowledgement at that call. The inquiry at line 598 takes an Int by value, raises
nothing, stores nothing and consumes no descriptor. The caller
checks for a negative number before converting it to int64. A
false answer needs no service request. Check a directory, both sorts
of links and removal of a missing file from pool jobs. Check terminal
and nonterminal descriptors on the program thread.

### 3.2. Query the compilation target

The installed `CompilationTarget` supplies the current target as the
default for each parameter. Its `is_x86()` query reads only the
target architecture at compile time. It takes no input, touches no
storage and cannot raise. The platform owns one explicit acknowledgement
on that call alone. Keep the mapping in §3 outside the acknowledgement.
Check the result on the supported x86-64 and AArch64 builds.

## 4. Local runtime operations

The checked `runtime` fact in the library contract chooses the operation for any
library. Keep the contract's modes, failure times and executor affinity.
Each declaration has no body. Common owns the timer queue and cancellation.

| Module and key | Result and responsibility |
| --- | --- |
| loop.slot | Use the typed executor reservation of §12. |
| diagnostics.stack | Return the complete native stack display in one string. An empty display is valid. |

Use the processor's own stack. A backtrace of the Rust service would
observe the wrong execution. The optional trace on a Mojo Error also
is available only in some builds. Preserve the entire available text.

All endpoints use the selected service's one Endpoint identity.
The service holds the slot and turn. An outstanding registration
keeps a loan live, never an independent descriptor owner. Retirement
invalidates delivery before reuse. Check descriptor reuse, retirement
with a live read, cancellation and independent executors together.

## 5. Mixed system calls and endpoint retirement

Use the generated typed reader for the nonlocal cases of a mixed
operation. Import reader modules through `service:` with the module path
and operation names of the input contract. A reader supplies the
matching result shape. No handwritten payload, symbol or status mapping.

All five process calls in §3 use the generated service. The public
Mojo 1.3 argument span has no matching source result, and the abort
and exit entry points have type parameters the reader cannot bind.
The native descriptions of chdir and getuid lack the required safety
facts. Keep one owner of each process operation. No standard-library
fallback, extra unsafe acknowledgement or duplicate credential path.

- `process/native.terminal` rejects negative descriptors. Use
  `std.os.isatty` to return null without a size query on a nonterminal.
  A terminal needs the service to query its size. Use the result of
  that query, including a subsequently closed terminal and an unknown
  size. Never substitute zero columns or rows.
- Standard streams, files, sockets, watches and child pipes all
  stay with the service under §9. A process-owned standard descriptor
  remains open when its service registration retires.
- Use the generated clock for both branches. In Mojo 1.3.0
  `std/time/time.mojo` lines 54–83 drop the status of clock_gettime
  and do not check signed nanosecond overflow.

Check a redirected channel, retirement of an adoption followed by
another adoption, a terminal without a size, a partial read, EOF and
the four identity combinations. Verify both clocks at the signed
boundary, including a failing host observation.

## 6. Addresses

Use the single opaque `Pointer<T extends Plain>` of
[the pointer package](../../../packages/pointers/design/LLD.md#3-machine-operations)
for the range bindings and machine operations. Identify
the type by the checked `pointer.Pointer` runtime role. Keep the
receiver a read input. Copy the address with identity, without a loan,
owner, integer constructor or cross-thread capability. Use the exact
preconditions in `common/contracts/pointers.json`. No operation
retains a borrowed argument, reenters or calls a callback. Only heap
allocation can fail.

| Operation | Required Mojo behavior |
| --- | --- |
| readAddress, address | Take the first address of the supplied read or mutable slice. Keep the offset and access rights. |
| heapAllocate | Check multiplication before forming the layout. Return aligned storage or its empty sentinel, without reading it. |
| freeBlock | Recover exactly the original live block and layout once. Skip the empty sentinel. |
| copyPrefix | Transfer only initialized, disjoint elements. A zero count forms no address. |
| Pointer.offset | Offset in whole elements within a single allocation through one past its end. Keep provenance. |
| Pointer.cast | Preserve the address, origin and address space. Read or copy no pointee. |
| Pointer.read | Read one complete aligned live initialized element including aggregates. |
| Pointer.write | Capture the whole input before the write. Initialize a complete element without reading old storage. |

Declare the boundary and obligations on the declarations in `src/pointers.ts`.
The ordinary module reader cannot expose an untracked address today.
Mojo 1.3.0 `std/memory/alloc.mojo` lines 325–344 and 928–955 separate
a movable allocation from the untracked pointer. A retained span would
impose an extra loan. A movable allocation cannot be an implicitly
copied raw address. Neither a foreign integer nor a copied buffer
preserves the contract. Use `pointer.address`, `pointer.heapAllocate`, `pointer.freeBlock`, `pointer.copyPrefix`,
`pointer.offset`, `pointer.cast`, `pointer.read` and `pointer.write`. The checked role
selects each operation. Keep each link unavailable until the writer
supplies that checked operation. No raw address crosses the host service.

Use the same `pointer.address` role for `readAddress` on `Slice<T>`
and `address` on `mut<Slice<T>>`. Both require `unsafe`. The caller
keeps the source live and stationary through the last access. A read
address and every derived pointer or descriptor are read only. Neither
operation retains the view. Test the address at a nonzero offset
without copying the elements. See the library and memory contracts.

`Pointer<T>.cast<U extends Plain>()` has one type argument and a read
receiver. It takes no value arguments and returns `Pointer<U>` by
value. It cannot fail, retain an argument or reenter. It runs on any
thread. The conversion itself requires nothing. The writer changes the
element type on the pointer itself as specified in Mojo lowering
§22.1.1. Any later read, write, offset or release must independently
meet the requirements for that operation.

The joint cases need empty storage, zero-sized elements, aggregate
transfer, coincident value and target, growth through a user allocator,
one-past arithmetic and the refusal of cross-thread capture.

Use the four bounded projections of A-2327. After checking the product,
use unsafe_alloc for a positive byte count or the aligned dangling
sentinel otherwise. The pinned allocator aborts on exhaustion. Only
size errors are catchable with this allocator. Pair the nonempty
allocation with unsafe_free. Copy a positive initialized prefix with
unsafe_memcpy using its element count. Use unsafe_offset only for the
representable displacement. Never free a leaked allocation by this path.
Read with p[] and write a complete saved value with p.write only when
the closed representation supports that copy and has trivial destruction.
Each obligation in the source still applies. Keep any unsupported
layout open for review.

## 7. Generated provider modules

Use one typed reader per generated operation in the installed service
package. It owns its rules, archives and returned types. Import via
`service:<module>`. Keep its module hierarchy, including submodules.
Use ordinary package resolution. Never stage generated sources inside
this platform package. Never recreate a symbol declaration or record
locally. Forward matching functions directly. Adapt only where a
platform-owned value crosses the boundary. Reuse network/types for
addresses and options.

Use the Endpoint of `service:io` throughout the platform. Re-export
the same nominal identity. Never introduce a second local handle.

| Module | Generated selections |
| --- | --- |
| clock, date | Both kinds of now, zone |
| process, process/native | Process ids, groups, credentials, signals, mask, resource and task observations, executable path and raw mode. Use §5 for mixed cases. |
| system/context | Working folder, starting environment and parent channel |
| os | System data, memory, affinity, kernel, priority, accounts, CPU samples and network interfaces |
| fs, fs/watch | Path observations (§8), open-file data, access, attributes, directory entries, rename, tree removal, open owners, position, synchronization and watch source |
| io | One form of endpoint, standard streams, retirement, reads, writes and synchronous readiness under §9. |
| network/address, network/socket | Resolution, interface scope, connection, options, names, half-close and datagrams |
| child_process/system, worker_threads/native | Child start, signal and reap, channel creation and handle transfers |

Import the local cases of §§2–6 directly. Service calls are
synchronous. Common owns blocking composition, retry and result
interpretation. Do not catch a service failure and retry locally.
Generated readers validate the extent before converting bytes and
restore the original detail under the external contract. A missing reader is
a link failure. Check the declaration list against every contract and
run the shared cases with the selected archive on each supported host.


## 8. One path observation

Expose `service:fs.statNumbers(path: string, follow: boolean): int64[8]`
unchanged. The service makes one observation with the requested
final-link policy. Keep mode, size, modification seconds and
nanoseconds, device, inode and access seconds and nanoseconds in
that order. The Mojo library does not describe the private type
of its timestamps in its public interface. The service already
returns all eight words with their exact types. This avoids a
second description of native timestamp fields.

Preserve a failed observation. Never probe existence or look up
the path again. An open file after unlink still uses `statFile`.

Check a regular file, a dangling final link both ways, a timestamp
before the epoch and an access error. Compare all eight words.

## 9. One service owner for all endpoints

Pin `@tsonic/service` at 0.3.0. Import all endpoint operations from
`service:io`. The common broker owns readiness. The optional third
input of `suspend` reads the current reference flag on the owner
thread as the concurrency contract specifies. Neither operation needs a native
endpoint role or a second wait table. No open transfers
a descriptor to the consumer. Standard streams and opened files use the
same service as connections. Preserve one registration and retirement
path, one kind of wait set and one ordering of ready indices.

RawFileDescriptor.read_bytes can perform a sequential read. It cannot
perform a positioned read, and the corresponding write_bytes discards
the count. Using that one operation would require a second file owner
and a mixed wait set. Instead pass each live initialized caller span
to the selected reader. Preserve short counts, EOF, zero capacity,
WouldBlock, BrokenPipe and the position of a sequential file cursor.
Do not replay partial operations. Check closing during a wait,
duplicate inputs, a standard stream with a file in the same wait set
and a file renamed before a positioned read.

### 9.1. Poll for the common executor

`platform:descriptor.waitReady` exposes `service:descriptor.waitReady`
unchanged. The common executor owns the wait table and holds each
registration, including the wake reader, until removal. Lend the
parallel descriptor and direction slices for one poll with the given
signed timeout. Return the ready indices once in service order, or
propagate the failure. Do not copy a descriptor, start a second poll
or translate an index to an endpoint here. Check the export against
the service signature and the common caller.

### 9.2. Register a signal source

`platform:process.signalSource` accepts the signal number and the
caller's error classifier. Keep the call-only input local. The service
classifies its own registration errors before transmission. Forward
the number once to `service:process.signalSource` and return its
`service:io.Endpoint` unchanged. Keep the classifier out of the wire
format. Do not invoke, retain or reproduce it on Mojo. A failed open
propagates the service error. The caller owns a successful endpoint
and closes it through the same service.

### 9.3. Release a signal registration

Expose `service:process.releaseSignal(number: int32): void` through
`platform:process`. The subscription count in common decides which
caller is the last. That caller requests restoration even if closing
the endpoint failed. Forward the original number and the service
failure unchanged. The service owns the saved disposition. A file
lease keeps the file alive and has no authority over a signal.

### 9.4. Hold the service's lease across a wait

Re-export `Lease` and `Endpoint` from the same `service:io` module.
The common broker keeps the value returned by `acquire(port)`
until detachment. Its type and last release belong to the service.
The platform must not copy the registration, synthesize another
lease type, or close the file when the waiter alone detaches.

### 9.5. Keep the service's portable resources

`service:io.Endpoint` and `service:io.Lease` are the bridge's resource
classes. The service represents each by a typed slot and a turn that
distinguishes later uses of the slot. Keep the classes and their
identity at the Mojo boundary. Forward `standard`, `close`, `read`,
`write` and `waitReady` with those types.

An open file, signal source, socket or channel transfers an Endpoint.
Operations on an open file, including `statFile`, `truncateOpen`,
`syncFile` and `changeMode`, take the same Endpoint. The service
retains the sole file owner. Mojo never detaches a descriptor,
reconstructs a file from an integer, or creates a second registration.
A call that requires a live lease obtains it from this Endpoint. Check
the same type through opening, acquisition, cancellation and close
with the generated service installed for both consumer targets.

### 9.6. Acquiring a lease and comparing endpoints

Re-export `acquire(port: Endpoint): Lease` and
`descriptor(lease: Lease): int32` from `service:io`. The lease owns
its retirement. The broker keeps it until detachment. The service
reader supplies the type's automatic end. The descriptor is valid
only while that lease lives.

Implement `same(left: Endpoint, right: Endpoint): boolean` in
Tsonic. Both slot and turn must match. Two uses of a slot in
different turns identify different resources, even if an operating
system descriptor was reused. Comparison takes no lease and can
also compare a retired endpoint. Check copies, distinct slots and
different turns for one slot.

### 9.7. Terminal state, mask and child handles

Keep one `TerminalState` per executor in `slot(executor, make)`.
Use `service:process/native.terminalState` as the factory. Lend the
stored value to `updateRawMode` for the duration of each `rawMode`
call. Pass null for a read and the requested boolean for a change.
The service owns the terminal settings and restoration. The token
cannot be copied. Releasing the last owner ends it once. This is
independent of the descriptor inquiry in §3.1.

Re-export `fileMask()` for observation on any thread. Re-export
`replaceMask(mask)` for replacement on the program thread. It returns
the previous mask. Preserve
§§9.2–9.3 for signal registration and release.

Pass the entire owned child plan once to `startChild`. The service
keeps any channel lease through startup. Use its `Launch`, `Handle`,
signal and reap operations unchanged. The result carries the handle,
process id, exit endpoint and three optional endpoints. Keep all
endpoints in the service's domain. Check all names and ownership
against the installed reader even when its archive is absent.
Check repeated reads and changes on one executor, separate executors,
registration and release, mask restoration and a child with a channel
against the matching native archive.

## 10. Comparison accumulator

`src/hash.ts` implements `platform:hash.keep(value: uint32): uint32`.
Call the pinned `std.benchmark.compiler.keep` with the initialized
scalar by read reference, then return the same value. The reader
establishes the signature and lifetime as in Mojo LLD 6 §20.
No address crosses the call. Check the comparison at equal length
for equal inputs, a difference at each end, and an empty input.
Read the compiled traversal. Neither this barrier nor one release
build provides a guarantee on timing.

## 11. Thread operations

The package imports Mojo symbols by their actual names from `src/native`.
The shared library owns mutex payloads, result posting and timers.
The platform supplies one join right for a dedicated thread, acceptance
of a void pool job and two synchronization primitives.

The scope borrows its body through the last join. Its adapter supplies
the caller executor internally when the body needs it. The native scope
takes only the body and invokes it with Group. Only the caller ends the
body, even on failure. Neither
the body nor the caller's executor passes to a worker.
Group keeps its join list at one stable address in an ArcPointer. Only
the invoking thread registers workers. Reserve their join rights
before launch. Join every accepted worker before releasing any loan
or parent environment, even on body failure. The first failed worker
in registration order supplies the single group cleanup failure. It
replaces a pending body failure. Without one, resume the body exit.

A Lock holds its gate and identity inline. Test the calling thread for
reentry before returning a Grant that points to the borrowed lock.
Fail on reentry. The pointer has the origin of the receiver and the
loan keeps the lock in place. Only destruction releases a grant.
A moved grant transfers this obligation. Wake only a registered waiter. No uncontended operation needs
a system call.
The identity word starts at zero. On first wait use the process
counter and compare and exchange to install a permanent nonzero number.
A counter that cannot advance must fail before releasing the grant.

A WaitSet stores the number of the first lock under its enrollment
lock. A wait on another lock returns false with its grant intact.
Otherwise release the grant under the enrollment lock and wait
atomically. Notifications take that same lock. Reacquire the grant
before returning true or propagating a wait failure. Only the borrowed
grant keeps the lock pointer. The wait set retains the number alone
after returning. Notifications carry no stored credit.

Dedicated jobs use the native thread completion for void or failure.
A detached worker retains its own completion. The process pool ensures
there is a worker before making the first transfer visible. Failure
before acceptance leaves cleanup to the caller. Additional workers
are optional once another worker can drain the queue.

## 12. Machine service bindings

The empty file `src/native/__init__.mojo` marks the Mojo package.
Check its exact location, zero length and signed digest. It supplies
no value. Every native body needs a value import from a header.
Keep device access, atomics and collectives with their allocation and
coordinate types in `gpu_memory.mojo`. They share `Note`, `View` and `Room`.

Use the section 8 companion modules at the ordinary native declaration.
Source declarations own the closed types, permissions and calling thread.
The target passes the selected caller executor after all declared inputs.
Executor reservation reads that trailing argument on the calling thread,
including a worker with its own executor. The native provider never
creates a second executor. The following replaces the corresponding
special cases in sections 4, 6 and 11 as their users migrate.

| Module | What crosses the boundary |
| --- | --- |
| allocation | Allocation[H,T] is a copyable identity of one aligned block. A header and a value occupy separate fields. Each survives a move of the handle. Loan either in place. Take moves out T once. Release transfers H and frees the block. Neither runs a user end. Preserve a distinct address for empty payloads too. |
| threads | Dedicated and pooled transfers own one void job. A handle has one join right. Jobs communicate results through ets storage. Preserve the original failure through join or ordinary ets completion. Use the grants and enrollment protocol in §11. |
| loop | One slot per closed allocation type and actual scope. Only a private binding takes the key derived by reserve. Only process slots need a shared grant. Thread and executor slots use a local initialization flag. A reservation serializes construction and rejects recursive initialization. Abandoning it permits a retry. Check the process grant or local vacancy before changing an entry. Publish the allocation identity with its cleanup job for local slots. The scope runs those jobs in reverse publication order. Only ets may construct, clone or end the payload. The broker owns idle accounting. |
| io | Keep the existing ets timer queue over monotonic waits. Keep service:io as the single owner of endpoint identities and leases. A wait uses the supplied executor. Never retain a descriptor without its live registration. |
| words, pointers | Use the existing volatile and fence module. Check the allocation product and use a typed aligned sentinel for empty storage. A view is exactly the requested Span backed by the pointer, with the input grant and origin. |
| diagnostics | Read the native cause and code without changing them. Claim a failure once under exclusive access. EMLINK gives 10, EBUSY and ETXTBSY give 11. ELOOP retains its code with kind zero. Stack and fatal exit are native. |
| interop | One opaque identity holds a native retain and release pair. Clone retains the same identity. End releases one claim. |
| text | UTF-8 byte lengths, scalar at a boundary, substrings between boundaries and construction of one scalar. Invalid or end offsets have no scalar. |
| hash | Publish one random UInt64 from the operating system per process. A failed read is an error. Read at most four UTF-8 bytes, first byte low. Missing bytes give zero. Keep all bucket and ordering policy in ets. |

Keep a missing provider capability unavailable. In particular, a target
cannot substitute a printed type name for a closed identity, choose an
executor state number locally or invent an idle time.

Derive the UInt32 key inside each reserve overload with
`typeid<Allocation<H, T>>()`. Only its private native call takes the key.
Use the process grant or local initialization flag to check that this
reservation owns a vacancy before publication. Keep entry addresses
stable as the registry grows. Reserve cleanup capacity before the
initializer. Publish in completion order even for nested initializers.
Each cleanup job is an Entry, which takes the executor as its one input.
Executor.close passes itself. The thread exit hook passes a new unused
Executor, which a job of a thread never reads.

Keep the process slot registry and its gate alive until process exit.
A detached worker may first ask for a slot after main returns, when Mojo
has already destroyed its `_Global` holders. In loop.mojo use one static
UInt64 address word initialized explicitly to zero. Access it only with
atomic operations. Load with acquire ordering. On zero, construct a
private table with an empty registry and its gate. Publish its address
by strong compare-exchange from zero with acquire-release ordering.
A loser receives the published address with acquire ordering, destroys
its own unused table including the gate and frees its allocation.
Only one table becomes visible. Nobody resets the address or retires
that table. Serialize registry lookup and insertion under its gate.
Only the stable slot address goes into a reservation.

On each Mojo upgrade recheck global teardown and the internal
`pop.global_alloc` operation. Mojo 1.3.0 calls DestroyGlobals in
`std/builtin/_startup.mojo` at lines 75 and 125. The constant memory
branch of `std/memory/stack_allocation.mojo` at lines 111–121 uses the
same named allocation, count, pointer type and alignment. Here use the
host address space and supply the initializer. Its type determines the
storage width. Check one aligned `[1 x i64] zeroinitializer` in LLVM IR.
Check competing reservations, a detached reader, a fresh lookup after
global teardown and leak detection both during main and after return.

A driver owns one Executor with slot storage alone. Put the registry,
end list and closed flag together in one shared allocation of `_State`.
Access it directly through `ArcPointer[_State]` on the driver path. Do
not add a second pointer to reach the state. `Executor.retained()` returns
a handle to that same allocation for an owned native callback selected
under [the callback rule](../../../../compilers/shared/design/hld/writers.md#native-callbacks-that-keep-the-calling-executor).
Copy that one handle at handoff, lend its Executor view on dispatch, and
release it after end. A confined call only borrows. A reservation borrows
its state during initialization. Moving the driver leaves the registry
in place. Close once before retiring its thread and refuse a reservation
after close even when a callback still holds the allocation. Foreign threads use the thread exit hook.
Process roots have no cleanup job or shutdown. Detached threads may still
clone their values after the driver returns. The caller’s ets broker
accounts for idle time. Diagnostics projects only a native Fault with kind ordinal,
numeric code and name. Use the shared ordinal table and preserve missing
values, zero and empty names. Common owns the nominal HostFailure and HostKind.
Executor.enter invokes the body once on this thread with the receiver as
its executor. Close once after all work, including on failure. End the thread
only in its outermost exit handler, never between jobs or on leaving an entry.

Both start and submit request a fresh executor. The checked caller supplies the
launch wrapper when needed. The native thread runs the supplied job once
and retires thread slots at exit. It does not wrap or inspect the job.

The process pool only accepts void jobs. Publish a job to the queue
once a worker is available. On refusal the caller still owns cleanup.
The completion callback inside the job takes the result and the error of
the work. A checked void job can still fail outside that callback. Nobody
can receive such a failure, so the worker reports its text and place and
ends the process with code 1. No program and no driver may rely on it.
The ets broker owns result posting and the single shared timer. There
is no native timer or executor wake. End all detached elements even on
failure, after committing the smaller length. The last escaping error wins.
Allocation stores both type arguments. A reservation can receive them at
publication, so both are pending. A pointer holds no T.

### Thread slot failure

Register a consuming end with each thread cell. Keep release of the cell
separate from reporting its outcome. Once admission closes, take cells
in reverse publication order. Free the cell even when its job fails.
Keep the last failure across the entire drain. After releasing the registry,
end_thread raises that failure. A dedicated thread publishes its final
outcome to join only after the drain. A foreign thread has no caller and
reports an unhandled failure only after all ends have run.

## 13. GPU device operations

Implement the [GPU contract](../../../common/contracts/gpu.json) in
`src/gpu.ts` over Mojo device primitives. Keep the queue, allocation,
view, room, point, graph and pin on the program thread. Read properties
once when opening the queue. Preserve allocation identity across subviews.
Only form a device address for nonempty storage. Retain every referenced
allocation and frozen upload through graph destruction or completion.

Checkpoint records an event after all earlier copies and fault snapshots.
Claim on the owner partitions snapshots at the point's sequence number.
Keep Entries, including issued pins, clock buffers and retained device
graphs, on the owner. Send only the event wait. Synchronize returns
proof of completion for that event. Inspect checks the match on the
owner and reads the first code, place and optional stamp. On any other
exit drain the event before releasing entries. Publish snapshots only
after successful fault copy and reset. A recording failure leaves all
submitted owners with the stream for retry or shutdown. The caller in
common owns the subscription, failure mapping, timing and materialization.
Each Point owns a single wait cell. Serialize synchronization of that
event across workers and abandonment. Entries retain the Point. Its last
owner clears the event in the locked cell, so a retained worker right
can only release an empty cell after that. Stream dependencies use the
original event on the owner without a host wait.

Graph capture borrows the callback for one synchronous build and restores
the queue on either exit. The adapter supplies any required executor loan.
No native capture input or retained graph stores the executor. Test the contract and compile the host operations
without launching device work.
