# C# platform operations

## 1. Admission

Start with no suppliers, private host bindings or platform cases. Keep the
package identity for selection. Remove the earlier implementation group
before admitting a new operation. Earlier platform imports and historical
contracts establish no demand.

Trace an operation from a public module or a selected language runtime
through shared ets. Check for an existing operation first. Admit one
minimal system call or exact .NET primitive only against its checked
contract, a recorded reason and a real caller. Applicable consumers include
node:, js:, the language, JSON, memory, SIMD, pointers and GPU. Keep policies,
formats, algorithms, validation and coordination in the shared layer.

Before implementing each requested group, specify its selected .NET calls,
types, effects, ownership, failures, lifetimes and outstanding limitations.
An unavailable operation remains open. Require an explicit core decision
for each native source and its exact contents. Never use unchecked
declarations. Each generated foreign entry requires its own
decision and proof. A check must reject a supplier or host entry with no
consumer. Remove the last entry and its case when the last consumer goes.

## 2. Direct operations

Keep the package independent of common. Its ETS modules import .NET
metadata, other selected platform definitions and only specifically
approved host bindings. The namespace is platform:. Provide only rows
with a call in the current shared tree. No helper that reimplements
shared policy, no native source files, no unchecked declarations.

Use System.Math for the 19 exact elementary functions, preserving
argument order for Atan2. Use Double.ExpM1 and Double.LogP1 for the two
near-zero functions. Preserve signed zeros, infinities and NaNs. No
composition from Exp or Log for the small-argument functions.

Read UTC ticks at Unix epoch precision and convert the difference to
signed nanoseconds, checking the endpoints before arithmetic. Use
Stopwatch.GetTimestamp and Frequency for monotonic time. Scale whole
seconds and the residual ticks separately with integer arithmetic.
Do not use a floating point conversion of the absolute tick count.

Obtain the platform stack text from Environment.StackTrace at the
runtime operation. Preserve the returned string without parsing frames.

Use OperatingSystem.IsLinux, Directory.GetCurrentDirectory,
RuntimeInformation.ProcessArchitecture and Environment.ProcessorCount
where those are the exact observations requested. Keep host kernel
machine and program architecture distinct. Query the actual executable
independently from the argument vector. Read the launcher's command
line once, including its first entry exactly once. Change directory with
Directory.SetCurrentDirectory. The executor owns initial-thread identity,
local slots, alarm references and lifetime, never a static program-wide
singleton. A value of a .NET enum is compared by value. Unsupported
members, virtual dispatch, enum equality and error projection are
compiler responsibilities. Preserve the full operating system failure.

## 3. Endpoints and network

Use one Endpoint carrying a Socket or a SafeFileHandle. Never retain
a Stream. Message ports use the transferred socket pair. Adopt only
standard descriptors
or a checked one-time transfer under §12. An endpoint has a single
retirement owner. Preserve the same managed resource across value copies.
Expose acquire(port), descriptor(lease) and same(left, right) at the
platform:io boundary. Use the existing acquisition and projection under
a live lease. Compare endpoint identities by the shared managed object.
Distinct publications may temporarily name the same descriptor. Common
socket identity remains the number assigned at publication in common.

[Socket thread safety](https://learn.microsoft.com/en-us/dotnet/api/system.net.sockets.socket?view=net-11.0#thread-safety)
permits one send and one receive at the same time. Enforce these limits
by the existing directional queues. Socket setup precedes publication.
Retirement and option changes are on the owner executor. The worker
file path uses [RandomAccess](https://learn.microsoft.com/en-us/dotnet/api/system.io.randomaccess)
for positioned reads on files. Keep the SafeFileHandle alive for each operation.
The [SafeFileHandle reference](https://learn.microsoft.com/en-us/dotnet/api/microsoft.win32.safehandles.safefilehandle)
does not establish general thread safety for arbitrary use. Do not give
all external types a sending capability. Require checked evidence for
the closed resource and the operations that consume it.

Use the service for sequential and append endpoints when a managed
offset operation cannot supply their semantics. Preserve a real open-file
identity through stat and close. Never seek then read or reopen by path.
All currently mixed-direction synchronous waits over several child
descriptors are service operations. Use the same wait for socket-only sets under §6.
Do not sequentially poll disjoint parts of a mixed set.

Re-export the network records and Option from service:network/types.
These are [the common shapes](../common/LLD-network.md#63-contract-records).
Use the same nominal Address for both .NET resolution and the system
resolver. Pass its results directly to the platform socket calls.
Convert a validated numeric Address to IPAddress and IPEndPoint with
its scope or to UnixDomainSocketEndPoint with the exact path.
Return the resulting EndPoint from a typed CLR function. Keep the
original instance and perform any reference widening inside .NET.
Use the five approved methods in src/network/SocketCalls.cs through
explicit file imports. UnixAddress and InternetAddress perform those
two constructions. SetIPv4Membership and SetIPv6Membership pass the
exact option object to Socket.SetSocketOption at its matching level.
ThrowSocketError raises SocketException with the pending code. All
five are synchronous managed calls. Keep nullability explicit, return
no new socket, preserve the original error and retain no descriptor or
option. The caller keeps its lease for the whole call. The C# reader
checks the source in the project and binds ordinary CLR calls. The
approval covers only these five operations and their recorded digest.

For the reverse direction serialize an EndPoint once. Use the same
SocketAddress reader on the result of ReceiveFrom. Select by Family
and check Size before reading. On Linux and macOS, read the two-byte
port in network order at offset 2 and construct IPAddress from the
four bytes at 4 for IPv4 or the sixteen at 8 for IPv6. Preserve the
four-byte scope at 24 in host order. Skip IPv6 flow information.
For DNS answers with an IPAddress in hand take the text and scope
directly. Reject other families outside the Unix case.
For Unix names read the bytes from the managed SocketAddress after
the two-byte family header on Linux and macOS. Preserve a leading zero
and all abstract bytes. Trim only the terminator of filesystem paths.
Reject invalid UTF-8. Never infer an abstract name from a display prefix. Remove
the scope from numeric text when returning an IPv6 address, preserving
it in scope. The interface name lookup uses the system interfaces and
their IPv6 index. System reverse resolution with service names and
forward resolution with the full hint set need system resolver semantics.
Use managed DNS for the no-hints case in §12.

Publish only a configured nonblocking Socket. Dispose an unreturned
socket after setup failure. Keep listener and accepted identities
separate. Bind, Listen, nonblocking Connect, Shutdown(Send) and
Disconnect(true) operate on that same socket. Return true for a completed Connect and false
for an in-progress connection. After readiness check the pending socket
error once. Preserve the typed connection error. Cancellation retires
the outstanding registration. The common owner closes a failed attempt.
An exception during Close cannot restore ownership. Preserve the
underlying cause, including a would-block result. Never infer success
from an earlier poll. For the common poll mixed file and socket sets
must use the same deadline. A thread-blocking wait is not asynchronous
readiness. The common broker owns readiness.

Use managed options for IPv6-only, NoDelay, reset on close, buffer
directions, broadcast, TTL, multicast loopback, keepalive and membership.
Compare IP addresses in Tsonic by family, scope for IPv6 only, and all
address bytes. The family determines the byte count. Use typed CLR
functions for IPv4 and IPv6 membership. Pass the correct address family
and interface index. A named IPv6
interface needs its actual index. Use SetRawSocketOption only to set the
two independent address and port reuse flags on the two supported
Unix families. Its payload is the managed native-endian encoding of the
integer 1. No native pointers. Preserve option failures.

For each packet receive, let the BCL write the sender into SocketAddress.
Read the sender directly from the filled address. Transfer
exactly the received bytes, including an empty datagram. A short packet
write is a failure. Use a bounded synchronous Span or ReadOnlySpan only
at a checked call with a proven non-retained buffer. No loan survives
the call. Until the reader and writer supply this evidence the binding
is open. The same rule applies to stream and positioned file transfers.

### 3.1. Nonblocking calls

Apply [the shared result rule](../common/LLD-network.md#10-shared-io-results).
A direct managed progress result passes through unchanged. Socket APIs
with no non-throwing equivalent retain the typed exception through the
compiler's failure projection. Accept only publishes a newly configured
socket. ReceiveFrom writes a SocketAddress and a bounded destination.
Send on a connected socket or SendTo with a destination carries exactly
one packet. Stream transfers return the precise count. Standard descriptors use a borrowed adoption. Positioned reads on files use RandomAccess with
the same file handle and do not alter its offset. No span escapes a call.

## 4. File operations and environment

Resize and flush an open file via its managed handle. Read a symbolic
link via FileInfo.LinkTarget, preserving relative text. Change permissions
on the path or on the exact open file via File.SetUnixFileMode. Use
File.CreateSymbolicLink and File.CreateHardLink with the new path first. For removal never substitute recursive deletion
or success on a missing path for an operation that requires the original
error. No check followed by an unprotected operation can implement
exclusive directory creation, anchored removal or an atomic rename.

Use one .NET environment snapshot per initial context, enumerated
as name=value entries. Use the declared IDictionaryEnumerator methods
and require both objects to contain text. No string conversion on an
arbitrary object can stand in for this check. The managed map has no
stable OS order. Never change the process environment to implement per-executor
changes. A worker inherits the parent's current values.


## 5. Executor operations

Use bodyless declarations and the public runtime keys in the adjacent
rules. Eligibility follows the checked runtime operation and closed
signature. Package name, package identity, module path, local spelling
and aliases are irrelevant. A mismatch fails under the common rules.

* loop.slot indexes executor storage by the closed nominal type. Reject
  reentry during creation and clear a failed initialization. Return a
  shared copy. Release the stored original when its executor ends.
  Never call a callback supplied through the result.
* loop.idle returns accumulated dispatcher wait nanoseconds.
* timer.start owns one cancellable deadline. Reference it only when
  requested. A zero delay resumes on a later turn.
* diagnostics.stack returns the calling target's stack text.

All targets use the same keys. Preserve the checked callback, close
and failure facts. No runtime operation goes through a foreign service.

## 6. Completion and readiness

A nonblocking Socket.Connect either completes or reports its exception.
Common handles pending progress. After readiness read SO_ERROR once
with GetSocketOption and throw the native SocketException on failure.
Throw directly inside the typed CLR function taking the error number.
The normal projection of a thrown native
value preserves kind and code.

For asynchronous readiness use the common executor broker. Its tickets
retain leases through cancellation or completion. The owner queries an
ordinary reference flag with the optional third input of suspend. Changing
the flag affects executor liveness independently of the operation result.
The platform supplies no readiness or reference runtime role.

For a synchronous call use one descriptor wait for every set, including only sockets.
Keep a lease on each position until completion, even for duplicate
entries. Preserve order, independent directions and terminal events.
The service owns the one millisecond deadline, retries on interruption
and polls once for zero. Splitting by resource or maintaining a
second set of interest lists would duplicate this policy.

## 7. Process and system

Use Environment.Exit and FailFast for final and abnormal termination.
Honor their non-returning contracts even though CLR metadata uses Void.
Use ProcessId for the current process. The parent number, credentials,
resource counters, signal dispositions and descriptors require service
operations. Console properties cannot observe a specified arbitrary
descriptor. Acquire the environment with the managed map.
TimeZoneInfo names do not supply the short historical name. Keep zone
resolution together in the service, including overlap and gap policy.

Keep one service TerminalState token per executor in `slot(executor, make)`.
Use terminalState as its factory. For each rawMode call lend that
same token to updateRawMode, including a query with null. Retain
no terminal bytes or second copy of the mode. The last executor
release retires the owned token on both normal exit and failure.
Reading the dimensions of a descriptor needs no mode token.

NetworkInterface.GetAllNetworkInterfaces provides the interface order.
Project each IP unicast address with its interface index in this list.
Preserve the physical address and loopback classification. Obtain the
IPv4 mask directly. For IPv6 expand the reported prefix to the full
mask and emit the numeric scope separately from the address. Keep all
format conversions local to the representation of the native observation.
No guessed addresses or interface lookup by a formatted name.

## 8. File boundaries and raw storage

Publish a managed open for equivalent flags and creation permissions.
For subsequent descriptor observations apply §12. Other opens use
the service. Do not split one open into creation and chmod. Directory
listing requires lossless names and all file kinds. A .NET directory
listing alone is insufficient. Deletion that needs link-safe traversal
or exact unlink semantics remains a host operation.

A raw pointer must denote stable storage for the full stated lifetime.
Do not encode an address in a movable array or a temporary reference.
Allocation, aligned element access, offset, copy and release require
the checked Plain representation of T, including its stride. Use a
single pointer type for those operations and the address, view and edit
runtime keys. Preserve all explicit unsafe preconditions. No implicit
pinning of arbitrary managed values or hand-written native bridge.

### 8.1. Closed pointer operations

Use the same opaque, non-sendable, non-shareable address role as the
three range operations in [the pointer design](../pointers/docs/design.md).
The six operations that address or transfer elements also need the
physical element layout. Bind the checked roles pointer.Pointer,
pointer.offset, pointer.read, pointer.write, pointer.heapAllocate,
pointer.freeBlock and pointer.copyPrefix. Do not infer authority from
the role text or signature alone.

Pointer<T>.cast<U>() has role pointer.cast. Both elements satisfy Plain.
The method reads the handle and returns a Pointer<U> with the identical
address, including zero. It has no arguments, cannot fail or reenter,
and needs no unsafe acknowledgement. It does not inspect the allocation,
convert an element, check alignment, copy storage or extend its lifetime.
Offset and access still require their own proofs for the new element.
Return storage only with the original allocation type and count.

For explicit raw uses only, the target needs the byte stride and alignment
of the actual closed representation. Allocate a stable suitably aligned
block or report failure, with no allocation for zero. Use NativeMemory
only for a proven unmanaged representation. A flat address supports
element offset, a complete load and a complete store. Transfer the
initialized prefix between disjoint blocks. Match allocation and release.
Neither Memory<T> on its own nor a handle to an ordinary movable object
can satisfy the language's stationarity rule. A source already managed
must stay at one physical location through all aliases and calls.
Descriptor elements with references and addresses obtained from movable
storage need a separate proof before admission. No unchecked cast, copy
on address acquisition, temporary pin or handwritten bridge qualifies.
These declarations do not supply that proof.

## 9. Generated service readers

Use the [host generator](../host/LLD.md) for the exact module of the
service: package. Import or re-export the checked function and its nominal types.
There is one entry per selected operation. No duplicate status decoding,
hidden call by name, handwritten native wrapper, or second wire layout.
No service supplier is linked until the reader and checked shapes exist.

* For child_process/system keep the generated Plan, Launch and Handle
  layout. Lend the required channels for the duration of launch. Publish every
  returned port under the same Endpoint rules, including the exit port.
  Signal and reap by child identity. Process.Start does not provide this
  atomic set of file actions, credentials and channel transfers.
* For worker_threads/native send borrowed descriptors alongside the
  bytes. Adopt each newly received right once, keeping its close guard
  through all subsequent decoding and endpoint construction.
* For fs/watch keep the registration owner and its signal port together.
  Use the service notification queue, preserving overflow and invalidation.
  A FileSystemWatcher callback alone has no such readiness endpoint.
* Nonzero resolver hints and resolveService need the system
  service database. Keep scopeIndex local. Retain all address fields and
  service shape. Use the generated os query alternatives and observation
  records for systemQuery, vmPages, kernelSnapshot, priority, accountDetails
  and nativeCpus. Keep the remaining three os operations local.
* Use the same generated modules for process identity and signal operations,
  Unix resources, credentials, terminal attributes,
  zone, metadata and path operations identified in §§4 and 7. Keep the
  local ProcessId branch. Accept the common signalSource error classifier
  as a synchronous, nonescaping second input. Send only the signal number
  to service:process. The implementation of the subscription classifies
  its own native errors. Never pass a callback over the wire, invoke it
  again after translation or retain it with the returned Endpoint.
  Forward releaseSignal(number) to service:process. The last subscriber
  restores the saved disposition even when endpoint close fails. A lease
  keeps the underlying file alive independently of signal disposition.
  Create symbolic links directly with
  File.CreateSymbolicLink(path, target). Use File.CreateHardLink for hard links.
  Bind target.linux by its checked zero-input boolean role. Both portable
  IL branches remain. OperatingSystem.IsLinux supplies the decision.

The .NET consumer takes one-time ownership of every transferred file,
socket, pipe, watcher and child channel. For an operation on one of
these resources the service receives a borrowed descriptor from the
lease. Keep the registration and every lease live to the end of the
call, including for arrays. Never store a borrowed number or use it
as endpoint identity. Direct service forwards use the same checked
types and propagate the same failure, including code and caller place.
The producer retires any unpublished result on failure. Use the
generated service types. No synthetic declaration.

## 10. Checked endpoint lifetime

The representation of §3 lives inside the runtime. Declare io.endpoint
as an opaque identity handle. Use free functions for both operations
involving native resources. The checked io.adopt consumes one Socket or
SafeFileHandle and returns the endpoint. The checked io.file takes a
lease and lends its resource from that input. Expose neither native
type on a member of Endpoint or Lease. Check the exact
closed resource union in both adoption and io.file. No Stream, numeric
descriptor or arbitrary disposable value qualifies. io.acquire claims a
live lease before observation. io.file lends the closed resource through
that lease. Retain a lease for the entire native call, including every
socket in a readiness set. Return neither the loan nor a copied resource
to user code.

The io.close operation seals admission and invalidates registrations.
An outstanding lease postpones disposal until the last user leaves.
A repeated close cannot release another identity. The lease is an opaque
platform owner. It is released on ordinary, failed and cancelled exits.
Its one backing resource is closed exactly once by the runtime.
Inactive handles reject new leases.
Use io.descriptor only when lending to a service operation.

### 10.1. Handoff from the service

Keep service:io resources, slots and turns inside their service. At open,
signal subscription and channel creation, service:transfer takes fresh
descriptors directly from the same owned files that would otherwise
construct service endpoints. No endpoint exists yet. Guard the received
descriptors in the bridge before any further checks. Only success transfers
ownership. A failed status yields no descriptor to inspect or close.

Wrap every fresh descriptor immediately in SafeFileHandle(fd, true).
Widen the signed 32-bit value exactly to the selected IntPtr input on
both hosts. Follow the constructor's metadata contract. Do not expose an
adoption function taking an arbitrary number. Dispose the handle on failed
endpoint construction. For a pair, protect both before installing either.
If one installation fails, retire its peer through its current owner. On
failed signal installation also restore the disposition. Once installed,
§9 owns signal release.

For a watch, service:transfer.watchOpen returns the registration owner
and a fresh signal descriptor. Adopt the descriptor into a local endpoint
and move the state into Watch. Lend the state to watchNext. The common
watcher closes the port while the registration retains its own platform
release. A failed adoption must release the unpublished registration.

For a parent channel, use service:transfer.adoptParent to verify both
the parent and inherited socket. An absent result leaves the input
untouched. Only a successful result becomes an owning SafeFileHandle.
The caller receives a local endpoint in both this and the watch case.
Test the wrong parent before a valid handoff on the same inherited
socket, and a real change of a watched file.

For a child keep the platform Plan and Launch in §9. Lend a local
channel under one lease while service:transfer.startChild reads the
request with its descriptor. No channel means no lease. Retain the
child Handle for signal and reap. Reserve room for four files and
four endpoints before launch. Protect exit, then each present input,
output and error pipe in that order. Use the same batch adoption as
for incoming worker rights. Preserve absent pipes. On failure close
each already adopted port and dispose each unadopted file. Let the
service retire the unpublished child handle.

For worker messages, acquire the channel and all outgoing rights and
retain these leases through the service call. Only their descriptor numbers
cross as borrowed inputs. Receive the bounded, fixed record of fresh rights
under the same handoff rule. Protect every received handle before publishing
a packet and retire the entire unpublished set on failure. No borrowed
number can become an owning handle.

Truncate, flush and chmod local files with RandomAccess.SetLength,
RandomAccess.FlushToDisk and File.SetUnixFileMode under the local lease.
Never pass a local file to a method expecting a service token.

## 11. Destination slices

Use a writable span on the caller's initialized range for Socket.Receive,
Socket.ReceiveFrom and RandomAccess.Read. No intermediate array or span
escape. Limit a transfer to the CLR span size. Return only the actual
count and, for a datagram, its sender. A zero stream request returns
before acquiring a lease. Keep service calls under the same slice rules.
The .NET socket assembly need not carry version 2 memory safety
metadata. Acknowledge the reader's condition only on the synchronous
Receive and Send calls. The acquired lease keeps the socket live,
the slice supplies the exact initialized range, Receive has exclusive
write access and Send only reads. Neither call retains the span.
Worker handle reception returns a count and handles without a byte list.

## 12. Native file and environment observations

Open an ordinary file with File.OpenHandle when its flags and creation
mode agree. Use FileShare.ReadWrite with Delete to avoid introducing a
sharing restriction. WriteThrough implements the sync flag. Use the
[default Unix permissions](https://github.com/dotnet/runtime/blob/v11.0.0/src/libraries/System.Private.CoreLib/src/Microsoft/Win32/SafeHandles/SafeFileHandle.Unix.cs#L29-L35)
only when no mode is requested or the request is 0666. For append,
unrepresentable flag combinations and custom creation permissions use
service:transfer.open under §10.1. Require one fresh same-process descriptor, checked
before transfer. Take ownership once with SafeFileHandle(fd,true), keep
close-on-exec and retire the transferred file exactly once. Until the
transfer is complete the sender owns cleanup. A service token or a
borrowed descriptor can never become an owning handle.

Bind io.standard for descriptors 0 through 2 to SafeFileHandle(fd,false).
Disposing the wrapper must not close the process descriptor. Use the
same lease protocol as for owned handles. Use RandomAccess with an
explicit offset only. Sequential I/O on a shared position, partial writes,
file status and descriptor wait can use a scoped descriptor under the
lease. Never reset a seekable standard file to offset zero. Keep native
link calls in the platform. [File.CreateHardLink](https://github.com/dotnet/runtime/blob/v11.0.0/src/libraries/System.Private.CoreLib/src/System/IO/File.cs#L1453)
is present in .NET 11 even where the XML index omits it.

For ordinary requests without hints, use Dns.GetHostAddresses with the
requested family. Return the supplied port and retain every IPv6 scope.
Pass hints through the host intact. Environment.GetEnvironmentVariables
returns a unique-key map. Observe the initial map once for the executor
context and preserve its enumeration order. Duplicate environment keys
and original OS vector order are not available on this target.

## 13. Operations under a descriptor lease

Import statFile, readSome, writeSome, readAt, writeAt and waitReady
from service:descriptor. Never hand this module an endpoint. Project
each number from a lease that remains live until the call completes.
Use statFile for the full eight metadata words. Sequential file and
pipe transfers preserve the shared offset through readSome and
writeSome. Socket streams use Receive and Send. For a nonnegative
file position use RandomAccess.Read. Requests without a managed read
equivalent, including a position on a socket, use readAt to preserve
the actual system failure. A positioned write uses writeAt because
RandomAccess.Write returns no partial count. A zero-length request
returns zero without touching the operating system. One wait
borrows every number and direction in source order under one deadline.
The descriptor service
uses null only for retry. Preserve it on read. For writeSome and
writeAt translate retry to the platform write count zero. The common
write result null denotes a broken pipe. Treating a full wake channel
as a broken one would lose the distinction. Leave all failures intact.

## 14. Executor wait

Expose the borrowed number operations of section 13 through
platform:descriptor by re-export from service:descriptor. Use this
same route in io.ts. The common executor owns the persistent poll
table, wake channel pair, token batch and wake drain on each platform.
No second table in this package. The C# target owns the leases and
maps live read and write generations to waiting tasks under part 9 §6.

## 15. Platform hash

Expose only `equal(a: Slice<uint8>, b: Slice<uint8>): boolean` from
`platform:hash`. After the common length check, call
`CryptographicOperations.FixedTimeEquals` directly with both borrowed
byte ranges. Retain neither range. Return the result or propagate the
failure. This ordinary .NET call needs no unsafe acknowledgement.
Keep state, copying, updates and digest production in
[the common engine](../common/LLD-crypto.md#6-selecting-the-engine).

The common engine’s C# selection owns IncrementalHash.CreateHash, AppendData,
Clone, GetCurrentHash and Dispose through ordinary CLR bindings.
State alone asserts Unsafe<Sendable>. Each handle has one owner behind
one mutex. No concurrent call or retained span is possible. A clone
starts a separate lifetime. The platform module still exposes only
equal. No reader exemption, generated marker or new C# runtime helper
is required. See common LLD-crypto §6 for the lock and drop rules.

## Thread operations

The attributed declarations in `src/threads.ts` provide the dedicated handle, start and
join declared in the [shared contract](../common/LLD-tasks.md#writer-contract).
Applications use [`common:threads`](../common/README.md#running-work-on-another-thread). The writer uses a new `System.Threading.Thread` for each dedicated start. A pooled job runs on the executor worker pool.

Use the ordinary bindings of shared part 14 §4 for the operations
of shared part 9 §§6–7. Bind Group, scope, Condition and condition to
explicit C# imports. The reader supplies the link and signature and the
author supplies the bounded parameter contract. No name implies a role.

The scope body has a fresh token for one synchronous invocation. The
token accepts one owned environment per launch, preserving any loans
until the enclosing call joins. Use the runtime dedicated start and join
all registered workers in registration order on both exits. The first
worker failure in that order replaces a body failure. Never detach.

Condition<T> is a shareable, sendable platform owner. Its factory borrows
Mutex<T> without keeping it. Give each condition its own wait set and
bind the mutex's stable 64-bit identity through the runtime factory.
Wait borrows the live guard exclusively, checks its identity before
unlocking, and restores the same locked guard on both exits. Signal one
or all registered waiters. Do not retain a notification, a guard, the
payload or a pointer to it. Predicate checks remain in the caller.

The explicit source `./Threads.cs` consumes the C# writer's public
Tsonic.Native inputs. Group and Condition<T> derive directly from Owner.
ScopeBody<Group> lends the token during the call and BoundedJob gives
a join action exactly once. Reserve a slot before calling Start. Dispose
the group synchronously on both exits. Use Mutex<T>.Condition() to
make a WaitSet and Guard<T>.Wait to park. The provider never needs to
know the implementation of a protected cell or callable environment.

## 16. Platform files under the public contracts

Part 16 §8 and the writer contract govern these bindings. Each public
declaration selects its native implementation by an explicit import.
No compiler recognition by source name. Use ordinary references and
typed fields. Keep policy and user ends in ets. No platform finalizer
or GC reachability test decides a language end.

* Allocation.cs stores H and T together in one stable class. Raw
  construction accepts both owned fields. Header and value lend the
  corresponding field by readonly ref under the caller's live grant.
  Only ptrEq is safe without a raw proof. The final strong end takes
  T once, clearing that field and leaving H available to weak owners.
  Final release takes H and retires the storage. Ets checks liveness,
  orders both ends and owns failure cleanup. No empty check on read.
* Threads.cs uses a non-reentrant grant over System.Threading.Lock.
  Return false on reentry. Each WaitSet uses its own monitor. Enroll
  before releasing the grant, release the monitor as the wait begins,
  and reacquire the grant outside that monitor even on interruption.
  A notification never becomes a permit. Keep ScopeBody and BoundedJob
  for region joins. Launch one void job on a fresh thread. The binding
  retains the unaccepted job on start failure. Join waits once or
  disposal detaches. Results, including detached results, live only in
  the ets shared slot.
* WordAccess.cs supplies the full memory fence and safe layout queries.
  Keep volatile access in the raw source using Volatile at the exact
  integer width. Use the existing U3 proof for a naturally aligned live
  stationary mapping with rights for that width. Only pointer operations
  may import the raw file. An allocator must check size and stride,
  preserve its unique deallocator, retain all loan origins and admit no
  address after retirement.
* Loop.cs holds one Allocation identity and one owned void cleanup job
  per closed type in the process, current thread or caller executor.
  Publish atomically. Reentry fails before blocking and failure permits
  retry. Retire in reverse publication order, continuing on failure.
  The package constructs, clones and ends every user value. Timer.cs
  supplies monotonic waiting to the caller registration. A handle owns
  reference changes and revocation. Dispatch only through the supplied
  executor. Do not synthesize scope or registration metadata.
* Pointers.cs uses U3 only for native storage. Allocate by the checked
  byte product and free once. Project a bounded raw span only under
  the pointer grant. Checked loans retain the origin. Managed slices
  continue to use rooted storage without escaping a pin.
* Io.cs owns an accepted Socket or SafeFileHandle. Seal acquisition on
  close and dispose after the final lease. Hold a SafeHandle reference
  until every descriptor use finishes. Keep socket and file access
  under the lease. The existing service owns descriptor polling.
* Diagnostics.cs reads a checked exception message and managed stack
  and performs terminal failure. The selected host and claim services
  retain native identity and exclusive offer state. Interop.cs clones
  a host claim by retaining its managed object, never by cloning its
  contents. A host resource with an observable end requires an explicit
  release contract.
* Text.cs exposes UTF-16 length, scalar-at-offset, exact unit slices and
  scalar construction. Interior and end offsets yield absence. Reject
  non-scalar boundaries. Search, traversal and case policy stay in ets.
* Hash.cs publishes one process key from RandomNumberGenerator through
  CLR type initialization. The map owns hashing and collision policy.

Only a complete header with the necessary ownership and effect evidence
can switch to its new companion. Keep the existing service paths until
the shared producer and its selected inputs are published.
