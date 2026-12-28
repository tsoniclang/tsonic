# Mojo platform operations

## 1. First users

Only a common operation or a compiler provision can call this package.
Use the checked source at the demand site. Keep this package independent
of common. Pin its current version and use the private platform: prefix
for the Mojo target. Never accept a historical binding as a request.

## 2. Scalar math

[Public values §2](../common/LLD-public-values.md#2-jsmath) supplies
the caller. Use the corresponding float64 functions from the installed
std.math in src/math.ts. For atan2 preserve the argument order y, x.
One scalar result is returned without retention or a callback. Preserve
nonfinite results. A domain outside the real numbers requires a NaN
result, never an unchecked call or a caller obligation.

Check each declaration and its transitive source separately before
admitting its safety and thread facts under Mojo LLD 6 §6. Leave any
unestablished fact at its existing conservative setting. The package
needs no hand-written Mojo, wrapper rules or target-side approximation.
The only random source is in common, Public values §3. No random
operation belongs to this module.

## 3. Direct observations and file operations

| Demand | Mojo 1.3.0 operation | Rule |
| --- | --- | --- |
| system/host.linux | checked runtime role `target.linux` | The selected CPU target determines the OS. |
| os.targetArchitecture | std.sys.info.CompilationTarget.is_x86 | On the supported x86-64 and AArch64 hosts return x86_64 or aarch64. The common layer owns public spelling. |
| process.programArguments | std.sys.arg.argv | Copy the immutable launch span in order, including argument zero. Keep no reference to the span. |
| process.changeDirectory | std.os.chdir | Use the validated path and preserve failure. |
| process.abortProgram | std.os.abort | Mojo ends abnormally by a target trap. It does not promise SIGABRT. |
| process.finishProgram | std.sys.terminate.exit | Pass the selected signed status to the system after event delivery. |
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

## 4. Local runtime operations

The checked `runtime` fact in part 16 §5 chooses the operation for any
library. Keep the contract's modes, failure times and executor affinity.
Each declaration has no body. There is no second scheduler.

| Module and key | Result and responsibility |
| --- | --- |
| loop.slot | One Shared<T> per closed nominal T and executor. Call the owned factory only during first creation. Reject recursive initialization and roll back on failure. Never invoke a callback through the returned state. |
| loop.idle | Count actual time spent waiting in the same monotonic nanoseconds as the executor. Never add overlapping waits. |
| timer.start | Start one referenced or unreferenced alarm. Zero still yields. Closing cancels it. |
| diagnostics.stack | Return the complete native stack display in one string. An empty display is valid. |
| io.endpoint | One opaque shared identity, with revocation and outstanding registration lifetime under part 16. |
| io.ready | Wait for one direction. Closing cancels the interest. Stale turns cannot deliver a result. |
| io.reference | Change only whether the interest keeps the executor alive. |

Use the processor's own stack. A backtrace of the Rust service would
observe the wrong execution. The optional trace on a Mojo Error also
is available only in some builds. Preserve the entire available text.

Service endpoints carry a slot and a turn. Only an outstanding poll
registration may borrow their descriptor. The generated provider owns
the transfer of a service endpoint and its retirement. Never turn its
slot into a RawFileDescriptor. The standard channels borrow process
descriptors. Retiring a channel cancels its registrations without
closing the process descriptor. Check descriptor reuse, retirement with
a live read, cancellation and independent executors in the joint run.

## 5. Mixed system calls and endpoint retirement

Use the generated typed reader for the nonlocal cases of a mixed
operation. Import reader modules through `service:` with the module path
and operation names of the input contract. A reader supplies the
matching result shape. No handwritten payload, symbol or status mapping.

- `process.identityNumber` calls `std.os.getuid` for the real user.
  That call widens the unsigned 32-bit result to Int. Convert it back
  without interpreting the high bit as a sign. Other credentials
  require the generated process reader.
- `process/native.terminal` rejects negative descriptors. Use
  `std.os.isatty` to return null without a size query on a nonterminal.
  A terminal needs the service to query its size. Use the result of
  that query, including a subsequently closed terminal and an unknown
  size. Never substitute zero columns or rows.
- `io.standard` and `io.close` use the checked runtime roles of part 16.
  Standard takes only 0 through 2. Retirement invalidates the turn
  before use of the underlying resource can end. A local owner closes
  its file once after the last lease. A borrowed descriptor is never
  closed. A service endpoint is retired by the service.
- Sequential reading on a local file requires a live local file loan.
  A read through a service slot uses the generated read, even for a
  null position. A local poll number cannot stand in for a file loan.
  Positioned reads, write progress and errors require the service.
  Do not replay an interrupted partial operation or guess an errno.
- Use the generated clock for both branches. In Mojo 1.3.0
  `std/time/time.mojo` lines 54–83 drop the status of clock_gettime
  and do not check signed nanosecond overflow.

Check a redirected channel, retirement of an adoption followed by
another adoption, a terminal without a size, a partial read, EOF and
the four identity combinations. Verify both clocks at the signed
boundary, including a failing host observation.

## 6. Addresses

Use the single opaque `Pointer<T extends Plain>` of
[the pointer package](../pointers/docs/design.md#3-machine-operations)
for the three range bindings and all six machine operations. Identify
the type by the checked `pointer.Pointer` runtime role. Keep the
receiver a read input. Copy the address with identity, without a loan,
owner, integer constructor or cross-thread capability. Use the exact
preconditions in `common/contracts/pointers.json`. No operation
retains a borrowed argument, reenters or calls a callback. Only heap
allocation can fail.

| Operation | Required Mojo behavior |
| --- | --- |
| heapAllocate | Check multiplication before forming the layout. Return aligned storage or its empty sentinel, without reading it. |
| freeBlock | Recover exactly the original live block and layout once. Skip the empty sentinel. |
| copyPrefix | Transfer only initialized, disjoint elements. A zero count forms no address. |
| Pointer.offset | Offset in whole elements within a single allocation through one past its end. Keep provenance. |
| Pointer.read | Read one complete aligned live initialized element including aggregates. |
| Pointer.write | Capture the whole input before the write. Initialize a complete element without reading old storage. |

Declare the boundary and obligations in `src/pointers.ts` and its rules.
The ordinary module reader cannot expose an untracked address today.
Mojo 1.3.0 `std/memory/alloc.mojo` lines 325–344 and 928–955 separate
a movable allocation from the untracked pointer. A retained span would
impose an extra loan. A movable allocation cannot be an implicitly
copied raw address. Neither a foreign integer nor a copied buffer
preserves the contract. Use `pointer.heapAllocate`, `pointer.freeBlock`, `pointer.copyPrefix`,
`pointer.offset`, `pointer.read` and `pointer.write`. The checked role
selects each operation. Keep each link unavailable until the writer
supplies that checked operation. No raw address crosses the host service.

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

`service:io` exports the service's Endpoint, locally called
ServiceEndpoint. A service endpoint identifies a live service slot and
turn. The platform Endpoint identifies a registered resource and has
its own lifetime. Its payload is exactly the local descriptor or that
service endpoint. Acquisition returns a lease. Borrow the payload from
the lease and narrow by its type. Never make a local descriptor from
a remote number. Hold the lease for the entire operation. A fresh file
transfer uses §9. Translate other returned handles at the platform
boundary and expose only the common contract to callers.

| Module | Generated selections |
| --- | --- |
| clock, date | Both kinds of now, zone |
| process, process/native | Process ids, groups, credentials, signals, mask, resource and task observations, executable path and raw mode. Use §5 for mixed cases. |
| system/context | Working folder, starting environment and parent channel |
| os | System data, memory, affinity, kernel, priority, accounts, CPU samples and network interfaces |
| fs, fs/watch | Open-file data, access, attributes, directory entries, rename, tree removal, open owners, position, synchronization and watch source |
| io | Reads through service slots, positioned reads, counted writes and a synchronous wait over endpoints. See §9 for sequential file reads. |
| network/address, network/socket | Resolution, interface scope, connection, options, names, half-close and datagrams |
| child_process/system, worker_threads/native | Child start, signal and reap, channel creation and handle transfers |

Import the local cases of §§2–6 and §§8–9 directly. Service calls are
synchronous. Common owns blocking composition, retry and result
interpretation. Do not catch a service failure and retry locally.
Generated readers validate the extent before converting bytes and
restore the original detail under part 14 §4. A missing reader is
a link failure. Check the declaration list against every contract and
run the shared cases with the selected archive on each supported host.


## 8. One path observation

For fs.statNumbers choose std.os.stat when following the final link
and std.os.lstat otherwise. Take one snapshot. The public stat_result
in std/os/fstat.mojo lines 45–91 and 180–233 supplies mode, size,
modification seconds and nanoseconds, device, inode and access seconds
and nanoseconds in that contract order. Keep the two timestamp pairs
separate. Each pair has public tv_sec and tv_nsec fields in
std/time/time.mojo lines 42–44. Read them through the returned value.
Do not create an instance of the private time type or depend on its
layout. The supported CPUs use a 64-bit Int. Read each word as int64.
Keep the native IOError at a failed lookup. Never probe existence or
look the name up again. An open file after unlink still uses statFile.

Check a regular file, a dangling final link both ways, a timestamp
before the epoch and an access error. Compare all eight words.

## 9. Sequential file reads

Use the handoff and lease rules of shared part 16 §5. The registration
owns the freshly transferred descriptor from a successful open. Take
a lease before inspecting its payload. For an empty destination return
zero without a system read. For a local file with no explicit position
pass the caller's mutable live span to std.io.RawFileDescriptor.read_bytes
once. This operation returns the number of bytes actually placed in
the span (std/io/file_descriptor.mojo lines 148–176). Keep the lease
through the call and any failure. The temporary descriptor value owns
nothing. A service token never becomes a descriptor.

Use the generated reader for a service endpoint or an explicit position.
Use a scoped loan for an operation on a transferred file. Preserve
WouldBlock for common to interpret. Keep counted writes with the service.
The raw write at lines 122–134 asserts full progress and discards the
count. Reopening a pathname or moving the cursor around a positioned
operation would change the observation under concurrent use.

Check short reads, EOF, an empty buffer, WouldBlock, a failed adoption,
close during a read, slot reuse, positioned reads leaving the cursor
alone and a file renamed before it is read.

### 9.1. The selected operations

Pin `@tsonic/service` at 0.3.0. This package supplies `service:io` and
`service:descriptor`. The platform is the only layer that distinguishes
the service token from a local file. The io.endpoint constructor adopts
the complete payload union. io.acquire holds a lease, io.file returns
its borrowed payload and io.descriptor lends a live number for the call.
The registration records borrowed standard descriptors separately from
transferred file ownership. Neither is manufactured from a service slot.

A read or write acquires once. Narrow the borrowed payload under that
lease. Call the service's ordinary read or write with its own Endpoint
for the remote arm. For a local arm, lend the descriptor to readAt or
writeAt with the explicit offset. A sequential read takes a mutable
local RawFileDescriptor value without adopting the number again. A
sequential write uses writeSome. Pass the whole caller range through
each branch. Never repeat a partial operation. The empty read returns
zero before any system call. Preserve output count, zero, null and
native errors, including WouldBlock and BrokenPipe.

A wait set uses service:io.waitReady and retains every source until it
returns or fails. Preserve input order, including repeated entries, and
the original deadline. No wait on one subset followed by another.
