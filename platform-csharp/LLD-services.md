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
