# 16. Platform files under the public contracts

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
* Loop.cs accepts the checked uint32 key supplied by ets at the raw
  reservation boundary. The three scope markers select distinct ets
  overloads. Only the key and the selected caller executor, where
  required, cross into C#. Use a Dictionary<uint, Entry> for each
  scope. A key identifies the same header and payload throughout
  its scope, including when two types have identical CLR layouts.
  The package constructs, clones and ends every user value.
* Timer.cs supplies monotonic waiting to the caller registration.
  The ets driver owns references and revocation. Dispatch only through
  the supplied executor. Do not synthesize scope or registration metadata.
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
On publication link an owned void job to the preceding publication.
Seal admission before draining. Clear the lookup and run all jobs in
reverse publication order, propagating the last failure. The executor
ends before thread retirement. A dedicated thread and each pooled job
retire their thread slots in finally, before join or completion. Discard
the thread registry even if cleanup fails so a reused worker starts empty.
The driver ends its thread on both exits. .NET provides no deterministic
exit hook for arbitrary foreign threads. For foreign threads with no
driver, collection reclaims their managed storage. No safety guarantee
may depend on an end there. This gives no deterministic observable drop.

Terminal state uses a private key from typeid of the platform's terminal
slot marker. Reserve in the caller executor. Construct only on a miss,
publish the service owner in Allocation and lend it to updateRawMode.
The ets cleanup takes the token and releases the header on both exits.
A failed factory leaves a vacant slot. No process-wide terminal cache.

## 16.2. Native operations retained by module

| Module | Work in ets | Operations that still need the platform |
| --- | --- | --- |
| child_process | Prepare the channel lease, adopt the four launch descriptors, unwind partial installation | The service starts and reaps an OS process and signals its handle. An in-process job cannot create that child or transfer its descriptor table. |
| fs | Choose open flags, adopt handles, retain the watch token and translate paths | File, FileInfo and RandomAccess perform links, modes, open, truncate and sync. The service supplies exact filesystem metadata, unrepresentable open flags, directory entries, credentials and watch events. |
| network | Prepare addresses, memberships, options, lease durations and packet limits | System.Net owns interface, DNS and socket calls. The service resolves flags and service names. SocketCalls has two exact EndPoint widenings, two typed multicast-to-object overloads and one SocketException throw preserving SO_ERROR. Allocation, locking and jobs cannot express these CLR conversions or a native exception throw. |
| os | Format addresses, masks, MACs and scope identifiers | Environment, RuntimeInformation and NetworkInterface observe the host. The service reads machine, kernel, account, capacity, priority and CPU data unavailable with the required fidelity from these APIs. |
| process | Form argument lists, handle signal rollback and own terminal state via executor reservation | Environment and Directory supply program identity, exit and working directory. The service owns credentials, parent and task information, limits, signal dispositions and actual terminal operations. Only the OS can restore the saved device mode. |
| system | Enumerate one snapshot and adopt the verified parent channel | Environment and Directory supply process state. The service verifies inherited descriptors. The selected target supplies target.linux. |
| worker_threads | Guard each send with leases, bound received rights and install or unwind every endpoint | The service creates the channel pair and transports OS descriptor rights. Managed jobs can transfer a claim within one process only. |

The seven directories contain one C# file, network/SocketCalls.cs.
Keep its five approved bodies unchanged. Service imports refer to
separately owned OS implementations. No additional native file belongs
to these modules.
