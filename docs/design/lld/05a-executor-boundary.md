# 5a. Executor boundary

Part 5 §13 specifies behaviour. Shared parts 9 §6, 21 §6 and 24 §2
own the signatures, installation and checked identities. Approval of
this projection does not grant approval to add native source files.

## 1. Broker selection

Call plan.requestBroker once for the installed C# wrapper. The CLR
retains scheduling. Do not request the common scheduling loop. Require the checked
endpoint and wake handle types and all seven instance identities.
The scheduler uses six. The seventh, idle, measures the wait of the
common executor. C# uses the duration around its own wait, which
includes both broker polls and Monitor.Wait. Count that duration
once. Do not demand the unused idle body. Select the single
registration body readyWhile(port, writing, referenced). The two-input
ready calls it like any other source caller. Anchor the other five
requests at a reached operation of that body through the shared provider
mechanism. Register requests only on a fresh local Providers. Preserve the returned request id for each host failure adapter and check its selected source and adapter against the checked factory and the demand. An unreachable registration needs no broker output. Test
each caller alone and together. Require every selected identity
before emission. Never identify a method by spelling or use the
underlying driver as another executor provider.

The shared broker alone holds the directional tickets, leases,
generations, retirement logic and polling budget. The queue needs no
list of descriptors. Emit a typed call for each operation. Bind the
wake handle using the actual returned storage and end its owner after
the last possible signal. The installed wrapper may rename all seven
exports. Test both renamed and unrelated source operations.

## 2. CLR scheduling and resource lifetime

Obtain handle on the owner and publish it under the queue monitor.
After microtasks and timer expiry, give wait the exact remaining
milliseconds and depth of ready callbacks. Set the sleeping mark
before unlocking. Call wait outside the monitor and reacquire it on
both exits. A post publishes work first and signals the sleeping handle
once. Clear the mark on return. Recheck queued work, including work
that arrived while wait reported false, before a Monitor.Wait fallback.
A true result requires a fresh check of work and deadlines. Only
wake may run away from the owner. No wake may outlive shutdown.

Acquire a lease under endpoint admission. Close seals that endpoint
before reporting cancellation to the owner. Invoke cancel on the exact
endpoint, never its descriptor. Release the lease only after removing
the registration. SafeHandle delays physical disposal but cannot signal
logical close. Never call the broker under the resource lock. Check
admission racing close, two owners of different waits, failed registration,
late wake, and shutdown with pending reports. Drain posted callbacks even
on failure. Call shutdown once at quiescence and release the wake handle.

## 3. Process slots

Keep the field per closed source type. Two source types can share a CLR
representation. A process field cannot live in an executor-local table.
Use the locked LazyInitializer.EnsureInitialized form with an initialized
flag and an eagerly created dedicated object gate. Reject entry when the
current thread already holds that gate. The monitor can otherwise admit
the same factory recursively. Leave the cell unpublished on a thrown
factory and allow retry. Copy the permanent strong result for each caller
and end its factory even if a value was already published. Check the same
alias, recursion, contention, failed attempt and independent-loop cases.

Lazy with serialized creation would cache a thrown factory. PublicationOnly
allows racing factories. A common mutex still needs one shared process root
and a way to reject recursive initialization. Neither the policy nor the
closed type identity requires a new handwritten C# class. Select the
generated fields only on reachable process.slot uses. Test a failed
creator while eight workers contend. Require one successful creation
and an independent claim observed by each caller and a later alias.

## 4. Failure delivery

Request the event plan from the wrapper independently of the broker.
Reaching the checked registry accessor selects the offer through the
same operation demand as a broker entry. With no selected accessor
emit no connection. Pass the held error and the task bit to the
selected offer. A normal return accepts. A throw carries the refused
or replacement failure. The common registry alone owns the claim,
listener choice and fallback.

Keep the unhandled fault until this turn has returned. Set the process
exit code to one on refusal, before lifecycle notification. Observe
the pending failure before polling, again after every live question
pass, and across a nested wait. Preserve the original fault on
refusal and the replacement when a handler throws. Never offer that
fault twice. Keep the lifecycle hooks separate from failure delivery.

Use one private common lookup for both the public accessor and
dispatcher. Calling the accessor from the dispatcher would make a
provider depend on itself. Keep cycle rejection intact. Check a
listener success, refusal and replacement, task priority and fallback,
a live question that reports then returns true, and admission of
sibling work after acceptance. Check the final status and stderr.

## Consuming worker entry

Implement shared part 16 and common LLD-tasks at reached runtime keys.
Both starts take the single owned, nullary, consuming Sendable job at
input zero. Invoke its selected dispatch with the saved binding. The
signature gives the closed payload. Use Unit for void, returning it
after the call. Select the same item type and release policy as Task
for either result, including an owned record with a release hook.
The callable rules are in [part 4](04-functions.md#consuming-calls-and-thread-guarantees).

Use a single job owner for both starts. An atomic claim transfers the
callback to execution or unstarted retirement. Run the body under
Loop.Run on the worker. End the job before leaving the loop and before
publishing the outcome. If cleanup fails after a result was produced,
end that result. Keep the original failure when cleanup follows an
error. A failed start retires the unclaimed callback once on the
submitting thread and fails synchronously. Never retry the operation.

* thread.handle is the sole platform owner, a Foreign containing a
  dedicated completion with IDisposable. thread.spawn starts one
  System.Threading.Thread. thread.join consumes that owner, joins the
  actual thread, takes the result or propagates the original failure,
  and retires the handle even on failure. It never pumps the caller's
  dispatcher. A named handle requires `move(worker).join()`. A fresh
  result can go directly to `spawn<int32>(() => 42).join()`.
  Dispose without a join detaches without waiting or
  cancelling. Serialize detachment and publication under a private lock.
  Whoever observes both takes any unclaimed result and ends it outside
  the lock. The worker retains the completion through publication.
  No job, release hook or dispatcher action runs under the lock.
* task.spawn queues the same job on Task.Run. Account for the pending
  producer with Events.Start before suspension and balance it once on
  delivery or detachment. Native owns the only recipient. Deliver on the
  caller's loop. Closing revokes resumption, retires an unclaimed job or
  leaves a running job responsible for completion. A late successful
  result goes to its release policy once. A cancelled job has no result.
  Preserve the separate start, delivery and close failure paths.

Exercise dedicated success, void, worker error, dropping before and
after completion, competing close and completion, and a taken capture.
Check the pooled result, void, error, close and the caller's thread.

## Ordered atomic access

Use the operation and orders of shared checked-program, Atomic call facts.
All orders may use sequential consistency. There is no dynamic order
operand or order switch. Only SharedOwners.reached proving no exposure
permits a direct load or store. Never remove a reached operation.
Evaluate receiver, expected and desired once, left to right, including
on mismatch. Perform the operation only after successful preparation.

* Load an exposed word with Interlocked.CompareExchange against zero
  and store or exchange with Interlocked.Exchange. Exchange returns the
  previous word. Use named comparand before value for strong comparison.
  Return the observed word on both paths. Boolean is zero or one.
  Keep the original native address in the address field, without an
  integer conversion or dereference. Reconstruct the typed raw address
  around the returned address. No additional permission follows.
* When a selected operation takes the address of a managed range, the
  program's RawAddress carries an origin and an offset. Refuse a selected
  Atomic of such an address at the type demand with CSHARP_LINK. A single
  native word cannot preserve both parts. Do not box a descriptor or pin
  a managed object. Other scalar cells remain available.
* For full 32 and 64 bit words fetchAdd uses Interlocked.Add and subtracts
  the saved increment from the returned sum in unchecked arithmetic.
  For a widened word compare-exchange in a loop. Truncate and sign or
  zero extend the sum before each attempted publication. A competing
  update supplies the next observed word. Do not repeat any operand.
  Use unchecked equal-width signed conversions for unsigned bits.
* The shared compiler refuses 128-bit payloads and recommends a Mutex
  of the same integer type. There is no wide atomic cell in C#.
* Exercise success, mismatch, same-value updates, operand failure,
  Boolean and address transport, narrow wrap followed by comparison,
  unsigned high bits and concurrent increments under checked arithmetic.

## Bounded native inputs

For shared parts 9 §§6–7 and 14 §4 use the ordinary native import
and export identity of the checked binding. A name, type or module
alone grants no rights. See [part 6](06-libraries.md#authored-native-declarations).
The provider and the generated assembly share these managed operations.

* A mutex offers a condition factory. Its existing protected cell has
  a zero-initialized 64-bit identity. On first binding reserve a nonzero
  number from a single process counter and install it by compare-exchange.
  Never wrap the counter. Concurrent factories prefer the installed
  number. A condition stores only that number and its own private monitor.
  There is no reference in either direction and no additional wait set
  for an unbound lock.
* An exclusive guard is lent by ref for the duration of the call.
  Check the live guard and identity before releasing anything. Hold the
  condition monitor across release and entry to Monitor.Wait. Signal
  under that monitor with Pulse or PulseAll. Leave the monitor before
  taking the original lock again in finally. Retry interrupted acquisition
  before propagating an interruption. Do not exchange the guard, snapshot
  its payload, run user code while unlocked or expose an unlock primitive.
  The guard keeps its sole outstanding release on every path.
* A Fresh call invokes the borrowed body immediately on the caller,
  with one fresh token. On Receiver hand off a single owned Binding.
  Its checked closure contains managed storage and evaluated positions
  for all borrowed paths through join. Never capture an in or ref
  parameter in an escaping delegate. Preserve the normal exposure,
  split and ownership proofs. No delegate conversion to a static loan.
* Reserve a registration before Dedicated.Start. A failed reservation
  ends the prepared job. After handoff the existing Entry alone claims
  and ends it on launch failure or worker completion. A scoped worker
  cannot detach. On either body exit join all in registration order
  before leaving the enclosing call. Retry interrupted joins. Raise the
  first failed worker in registration order in place of any pending body
  error. If all workers succeed resume the body outcome. Nested calls
  have separate registration lists. Never pump the dispatcher at join.
* Exercise a wrong guard caught under lock, two wait sets, notification at
  the release boundary, predicate replacement, late and competing waiters,
  failed start, borrowed split ranges, nested scopes and reversed failure
  completion. No extra runtime role identifies a library operation.

### Forwarded jobs

For selected code with a bounded worker, use one shared Suppliers table.
At each reached Receiver call, resolve the actual input in its caller's
body. Resolve a named function by its instance and a closure build in
the supplier's own body. An incomplete set cannot establish the worker
boundary. Report CSHARP_LINK at the call before emission.

Include every supplied target in the dispatch for the checked input
type. Exclude its closure from stack-only specialization, including
when the worker is forwarded by a parameter, a capture or a widening.
The ordinary binding already carries the evaluated environment and
selects the actual target at invocation. Do not synthesize a closure,
replay its captures or add a second dispatch at the forwarding site.

### Evidence for bounded and atomic forms

A bounded adapter requires the complete method signature and, on an
instance call, a resolved owner matching the reader's declaration. A
missing identity cannot match. Apply the managed address restriction
only to a payload explicitly identified as the pointer runtime class.
The atomic helper pass borrows each assigned expression. The routine
retains the expression for emission.
