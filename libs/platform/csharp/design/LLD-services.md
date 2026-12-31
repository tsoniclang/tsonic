# 16. Platform files under the public contracts

The library contract and the writer contract govern these bindings. Each public
declaration selects its native implementation by an explicit relative
import from src/native. Keep all eleven C# provider files together
there. Import their actual CLR names without a compiler naming rule. Use ordinary references and
typed fields. Keep policy and user ends in ets. No platform finalizer
or GC reachability test decides a language end.

Each owner in these provider files names Tsonic.Native.Owner directly.
Only that marker in inspected source lets the reader infer ownership.
For an explicit owner with platform release, the native class or struct
must implement System.IDisposable in metadata, including through a base
class. This allows unmodified library owners such as FileStream. Grant
travels by move and is disposed in place without interface conversion.

* Allocation.cs stores H and T together in one stable class. Raw
  construction accepts both owned fields. Header and value lend the
  corresponding field by readonly ref under the caller's live grant.
  Only ptrEq is safe without a raw proof. The final strong end takes
  T once, clearing that field and leaving H available to weak owners.
  Final release takes H and retires the storage. Ets checks liveness,
  orders both ends and owns failure cleanup. No empty check on read.
* Threads.cs uses a non-reentrant grant over System.Threading.Lock.
  Return a Grant struct with one nullable reference to the Lock and
  fail on reentry. Pass it by reference to wait. Only Dispose releases
  the grant. Clear the reference there so a repeated Dispose on the same
  slot cannot release a later acquisition.
  Each WaitSet uses its own monitor. Bind it
  under that monitor on first wait to the held lock's stable identity.
  A lock starts with identity zero. Under its grant, assign a nonzero
  number once from the process-wide 64-bit counter by compare-exchange,
  refusing exhaustion before wrap. Keep only that number in the set.
  A foreign lock returns false without binding, releasing or enrolling.
  The ets caller reports the mismatch. After a successful wait return
  true with the original lock held. Enroll
  before releasing the grant, release the monitor as the wait begins,
  and reacquire the grant outside that monitor even on interruption.
  A notification never becomes a permit. Keep ScopeBody and BoundedJob
  for region joins. Launch one void job on a fresh thread. The binding
  retains the unaccepted job on start failure. Join waits once or
  disposal detaches. Results, including detached results, live only in
  the ets shared slot. For pooled work the package owns up to four
  background threads so a job can block without occupying a CLR pool
  thread. Keep one FIFO queue, the worker count and the idle count under
  one monitor. Start one worker on demand when queued work already
  covers every idle worker. Refuse on start failure only if no worker
  exists. Enqueue the owned Action once, wake one waiter and return void.
  Run each job outside the monitor. The ets job owns completion,
  including failure. A checked void job can still fail outside its
  completion callback. Nobody can receive that failure, so the worker
  lets the exception leave its thread and .NET ends the process with its
  text. No program and no driver may rely on it.
  Each job receives fresh executor evidence. Thread
  slots survive between jobs. Only the worker's outer finally retires
  them on exit. The concurrency contract requires a scoped group to join every
  worker and propagate the first failed join in registration order,
  replacing any body failure. Catch a body exception inside scope before
  joining. CLR exception filters run before finally blocks. A caller
  must only observe the outcome chosen after every join.
* WordAccess.cs supplies the full memory fence and safe layout queries.
  Keep volatile access in the raw source using Volatile at the exact
  integer width. Use the existing U3 proof for a naturally aligned live
  stationary mapping with rights for that width. Only pointer operations
  may import the raw file. An allocator must check size and stride,
  preserve its unique deallocator, retain all loan origins and admit no
  address after retirement.
* The three scope markers select distinct reserve overloads in loop.ts.
  Each derives the uint32 key from the complete allocation type and
  passes it to a private binding. Only the key and the caller executor, where
  required, cross into C#. Use a Dictionary<uint, Entry> for each
  scope. A key identifies the same header and payload throughout
  its scope, including when two types have identical CLR layouts.
  The package constructs, clones and ends every user value.
* Pointers.cs uses U3 only for native storage. Allocate by the checked
  byte product and free once. Project a bounded raw span only under
  the pointer grant. Checked loans retain the origin. Managed slices
  continue to use rooted storage without escaping a pin.
* Io.cs owns an accepted Socket or SafeFileHandle. Seal acquisition on
  explicit close. A second explicit close fails like acquire on a
  closed endpoint. The final lease releases the resource once. Owner
  disposal remains idempotent. Hold a SafeHandle reference
  until every descriptor use finishes. Keep socket and file access
  under the lease. A lease is a socket lease or a file lease. Each
  concrete state stores one non-null readonly reference of its exact
  type. Check the live lease and the variant before returning a readonly
  ref to that field. Use the common base for the handle grant and its
  single release. The existing service owns descriptor polling.
* Diagnostics.cs reads native fault detail and the managed stack,
  and performs terminal failure. The language reads error.message
  directly without a platform operation. The selected host and claim services
  retain native identity and exclusive offer state. Interop.cs clones
  a host claim by retaining its managed object, never by cloning its
  contents. A host resource with an observable end requires an explicit
  release contract.
* Text.cs exposes UTF-16 length, scalar-at-offset, exact unit slices and
  scalar construction. For synchronous text reads use the
  borrowed ReadOnlySpan<char> of the visible input. Decode one Rune
  at the offset. Only sliceUnits materializes a string, from the
  requested range. Compute utf8Length directly with Encoding.UTF8.GetByteCount,
  including replacement of an unpaired surrogate. Counts beyond Int32.MaxValue
  bytes exceed the supported platform size. Interior and end offsets yield absence. Reject
  non-scalar boundaries. For findUnit, accept a single non-surrogate
  UTF-16 unit and a starting offset. Return absence for an invalid unit,
  a start at or beyond the end or a miss. Use IndexOf(char) on the
  borrowed suffix and add the starting offset to a hit. Retain neither
  span. Position checks, choice of search and case policy stay in ets.
  For compareScalars borrow two visible ReadOnlySpan<char> inputs on any
  thread. Neither input escapes. The operation cannot fail or reenter.
  Equal span lengths and the same first reference prove equality.
  Otherwise skip the common UTF-16 prefix with CommonPrefixLength. Order a proper
  prefix first. At the first mismatch, a high surrogate starts a scalar
  above every BMP scalar. Matching high surrogates leave two low units
  whose order is the scalar order. Otherwise compare the two different
  units directly. Return −1, 0 or 1 without allocating or normalizing.
* Hash.cs publishes one process key from RandomNumberGenerator through
  CLR type initialization. The map owns hashing and collision policy.
  Inline unitWord aggressively. Read at most two UTF-16 code units by
  indexing the nonretained ReadOnlySpan<char>. The first occupies bits 0 through 15 and the
  second bits 16 through 31. An out-of-range unit contributes zero.
  Check the unsigned offset against length before narrowing or adding.
  Never decode scalars, copy a slice, or depend on host byte order.

Only a complete header with the necessary ownership and effect evidence
can switch to its new companion. Keep the existing service paths until
the shared producer and its selected inputs are published.

## 16.1. Publication and retirement

Reserve the entry and its rollback owner before calling ets. Return the
published Allocation identity immediately on a hit. On recursion by the
initializer reject the request. On an abandoned reservation remove the
unpublished entry. Publish exactly once with no allocation between the
handoff and commit. Validate the typed identity before giving out a hit.

Process slots have static lifetime. A detached worker may still clone an
identity after the driver returns. Serialize initialization by key,
releasing the monitor for the factory and waking waiters on rollback or
publication. ProcessReservation.publish takes only the identity. The
registry has no close state, shutdown, retirement list or cleanup job.

Thread and executor slots are confined to their owner. Use a ThreadStatic
registry for the present thread and one ScopeSlots on each executor.
On publication link an owned job to the preceding publication. The job
takes the closing executor.
Seal admission before draining. Clear the lookup and run all jobs in
reverse publication order. Detach each job before invoking it. After
all jobs have run, propagate the last escaping failure, which replaces
any earlier job or cleanup failure under the failure model. The executor
ends before thread retirement. The outermost owner of a dedicated
thread retires its thread slots in finally, before join returns, even on
a job failure. A launch, callback, or pooled job does not end its thread.
The driver retires main-thread slots at the true outermost exit. Discard
the registry even if a release fails. .NET provides no deterministic
exit hook for arbitrary foreign threads. For foreign threads with no
driver, collection reclaims their managed storage. No safety guarantee
may depend on an end there. This gives no deterministic observable drop.

Executor is a platform owner. Its checked constructor records the current
thread. enter invokes its one synchronous callback with the receiver
as hidden executor, without ambient lookup or a second pump. Only this
callback has receiver executor evidence. Operations with caller evidence
take that executor first. The native executor owns only its slots.
Close seals entry and drains the slots on both exits. Dispose also closes
an unentered owner. The ets driver owns the broker pair, notifications
and idle accounting. Common executor/timer.ts alone owns registration,
references, deadlines and revocation. There is no native timer module.

For hidden class contents under the external contract, state both Allocation
positions as stored. Both reservation positions are pending through
publication or abandonment. Pointer carries only an address. Its type
argument is absent from the handle, with raw rights and lifetime proved
independently at each access. These facts belong to the class and do
not describe the type parameters of factory functions.

The terminal token, the terminal observation and the mode operation
are direct service exports. The common package owns the per-executor
rawMode policy, including reservation, cleanup and retry.

## 16.2. Native operations retained by module

| Module | Work in ets | Operations that still need the platform |
| --- | --- | --- |
| child_process | Prepare the channel lease, adopt the four launch descriptors, unwind partial installation | The service starts and reaps an OS process and signals its handle. An in-process job cannot create that child or transfer its descriptor table. |
| fs | Choose open flags, adopt handles, retain the watch token and translate paths | File, FileInfo and RandomAccess perform links, modes, open, truncate and sync. The service supplies exact filesystem metadata, unrepresentable open flags, directory entries, credentials and watch events. |
| network | Prepare addresses, memberships, options, lease durations and packet limits | System.Net owns interface, DNS and socket calls. The service resolves flags and service names. SocketCalls has two exact EndPoint widenings, two typed multicast-to-object overloads and one SocketException throw preserving SO_ERROR. Allocation, locking and jobs cannot express these CLR conversions or a native exception throw. |
| os | Format addresses, masks, MACs and scope identifiers | Environment, RuntimeInformation and NetworkInterface observe the host. The service reads machine, kernel, account, capacity, priority and CPU data unavailable with the required fidelity from these APIs. |
| process | Form argument lists and handle signal rollback. Common owns the executor reservation for terminal state | Environment and Directory supply program identity, exit and working directory. The service owns credentials, parent and task information, limits, signal dispositions and actual terminal operations. Only the OS can restore the saved device mode. |
| system | Enumerate one snapshot and adopt the verified parent channel | Environment and Directory supply process state. The service verifies inherited descriptors. The selected target supplies target.linux. |
| worker_threads | Guard each send with leases, bound received rights and install or unwind every endpoint | The service creates the channel pair and transports OS descriptor rights. Managed jobs can transfer a claim within one process only. |

The seven modules use one C# provider, src/native/SocketCalls.cs.
Keep its five approved bodies unchanged. Service imports refer to
separately owned OS implementations. No additional native file belongs
to these modules.


## 16.3. Host failures

An Error argument of a native call carries its checked exception.
The runtime keeps the original host exception in InnerException.
Return no detail for an ordinary error without a cause. Follow preserved
causes to the native origin and return a detached immutable Fault owner
with kind(), code() and name(). A native failure with no recognized
mapping still returns Other. No message parsing, tag reflection,
registration or dependence on the exception's offer state.

Use the [common interface numbers](../../../common/design/LLD-text-and-graphs.md#native-fault-numbers).
Only common constructs the nominal HostKind and HostFailure. Preserve
a Win32Exception's NativeErrorCode verbatim, including zero, and a
SocketException's code independently of its semantic SocketError.
For an IOException accept a direct positive Unix errno. Never extract
the low bits of a facility HRESULT. The same HRESULT can represent a
different condition on Unix. With no explicit native code, use the
typed exception for the category and leave the number absent.
Distinguish Linux and macOS errno values. On both, map EMLINK (31)
to TooManyLinks and EBUSY (16) or ETXTBSY (26) to Busy. ELOOP
remains Other with its original code. A numeric .NET origin has no
symbolic name.
