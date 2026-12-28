# 5a. Executor boundary under review

Part 5 §13 specifies behaviour. The split here is a proposal for review.
It grants no approval for native files. Hold the changes to Readiness,
Events, Endpoint and ProcessSlot out of publication under part 8.

## 1. One owner for wait policy

Keep the five checked driver calls in common. Build one executor policy
in ets beside common/src/executor/wait.ts. It owns membership by direction,
ticket creation and removal, independent generations, stale answers, failure
of the whole set, reopening, exhaustion and the poll budget. It calls
open, change, sleep, wake and close on its driver. Leave the descriptor
table and private channel in the driver. Do not repeat these decisions in
the C# queue. A generation change still submits both directions together.

The five driver calls alone cannot hide the policy. Change takes tokens
already assigned by its caller. Sleep receives no ready count and returns
tokens, with no continuation or failure recipient. The checked projection
needs the common policy as its entry, including registration and detach.
Do not reinterpret driver keys or forge an extra target call. Agree the
entry types with the shared owner before replacing a driver call.

The common owner needs a means to return a ticket to registration, end
it from detach, receive the timeout and ready batch depth at wait and
complete the collected tickets before any resumption. Wake gets only the
writer and no table lock. Shutdown retires the whole set before giving up
the leases. End or cancel a ticket exactly once. On a failed update retire
the set before propagating failure. No callback may run under a table lock.

## 2. CLR scheduling and resource lifetime

After microtasks, offer the next deadline and ready depth at one wait
boundary. Under the same monitor that guards enqueue, publish the sleeper
before unlocking. Reacquire on both exits. An enqueuer signals the published
sleeper once after posting. Prevent retirement until wake returns. The CLR
monitor wait remains the path when there is no descriptor wait. A monitor
pulse cannot interrupt an OS descriptor wait. Count only time spent waiting.
Drain callbacks after the first failure and preserve that failure at shutdown.
The queue owns these actions even without descriptor registrations.

Use Registration for the single completion, late report rejection, detach
and dynamic reference query. That query belongs to the endpoint. An
ordinary task suspension without the query would keep an unreferenced
wait alive. Acquire a lease under endpoint admission. Serialize closure
with registration and signal revocation after leaving the lock. A retained
SafeHandle prevents fd reuse. It cannot report logical closure. Consider
CancellationTokenSource and a disposable registration per lease in place
of a second collection. Test registration concurrent with close, detach
during cancellation and failure before publication. Do not rely on
disposing the SafeHandle to wake a waiting registration.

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
closed type identity requires a new handwritten C# class.
