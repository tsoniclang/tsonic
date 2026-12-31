# Library slots and channels

Follow the concurrency and library contracts. The compiler sees normal overloads,
ownership, conditions, tasks and provider calls. No new language names.

## Slots

```ts
import { slot, process, thread, executor } from "common:threads";
const lock = slot<Mutex<State>>(process, makeLock);
const scratch = slot<Buffer>(thread, makeBuffer);
const service = slot<Service>(executor, startService);
```

The example calls belong in function bodies. The selectors are empty
value-class constants. Select by nominal type. A number or string cannot
select a lifetime. The slot overloads in common:threads choose a reservation in
platform:loop. The reserve overload derives the checked key from typeid
of the complete allocation type. No public numeric key can select a
different payload. The process
overload stores an Arc, the thread and executor overloads store an Rc.
The platform sees allocation identities and retirement actions. Only
the caller of the common overload runs the factory.

| Owner | Key and release |
| --- | --- |
| process | One closed type across all live executors. Require Send and Sync. The process keeps its root until exit, including while detached workers can still read it. |
| thread | One closed type per live native thread. Reuse across pool jobs on that thread. Release on thread exit even when the OS recycles its id. |
| executor | One closed type per executor instance. Retire after callbacks and detach, before destroying the instance. A new executor starts empty. |

An alias gets the same state. An independent state needs a different
type. The first caller claims an empty key. Do not run factories,
destructors or callbacks under a registry lock. Fail same-thread recursive
entry before waiting. A competitor waits and retries the lookup. Commit
only a complete owner. Wake competitors after publication or
rollback. On failure release the attempt, reset the key and propagate
the failure. A later factory may succeed. Dispose every unused factory
on its caller. Never undo publication if disposing a losing factory fails.
Once shutdown starts admit no new initializer. Finish pending calls and
release thread and executor shares in reverse publication order. Ordinary shares
can outlive the registry. Never substitute one lifetime for a missing one.

`current<T>(executor)` in threads/slot returns the live share of the
executor or null. It reserves the key, reads the entry and releases the
reservation without a publication, so it creates no state and no
retirement. Only common code uses it: the driver asks for the event
registry and the exit status at every end of a program.

| Use | Scope and reason |
| --- | --- |
| Rust process MaskLock, process/signals Slot list and os MachHost | process. Threads share the mask, signal installation and host port. |
| Rust, Mojo and C# process/native TerminalState | executor. Each owner holds its own lease on the service. |
| executor/loop Loop and executor/broker Broker | executor. Tickets, interests and continuations belong to a single driver. |
| console/program ConsoleState | process. All threads write to one terminal and share its groups, counters and timers. |
| events/program Owner, stream/marks Defaults | executor. The owner registry and high water defaults retire together. |
| performance/clock Origin, performance/timeline Timeline, random Samples | executor. Clock baseline, observer deliveries and the sample cache follow the loop. |
| network/agent Manager, pool Fetch, settings Defaults, socket Ids | executor. Socket ownership, limits, defaults and ids cannot alias another loop. |
| network/dns/resolver Order and ResolverState | executor. Share ordering and resolver defaults within one instance. |
| process/auxiliary Scales, context Environment, current Title, status ExitState | executor. Program observations, environment overlay, title and final code follow the instance. |
| process/greeting Greeting, rooms Parent and Rooms, signals Subscriptions | executor. Startup message, parent port, membership and listeners are local. |

None of these executor states has native thread lifetime. A scratch
buffer shared by successive jobs on a worker is a thread example.

## Scope and predicate waits

Expose the declarations from `platform:threads` through `common:threads`.
Bind ordinary native symbols by module and export. Keep guard access
inside the wait operation. Never export raw unlock. Pass an
`owned<() => void>` job to spawn. A body's `region: "fresh"`
in `scope(body)` introduces a Group for that synchronous call only.
`s.spawn(job)` uses the receiver's region. It launches the job once,
accepts only a proved disjoint loan and joins all accepted jobs before
leaving scope on either exit. Never let the group escape. For example,
`scope(s => { s.spawn(() => fill(left)); fill(right); })` requires a
proved split. Two writes to left are invalid. A provider without thread
launch must refuse a reached scope launch.

Construct `new Condvar()` from `common:mutex`. Its first wait binds
the set to one mutex identity. It keeps no loan into the payload.
Use `let g = state.lock()` and `while (!g.value.ready) changed.wait(g)`.
The parameter of `wait<T>` is `mut<MutexGuard<T>>`. Reject a surviving
payload loan. A different mutex fails before unlocking. On an admitted
wait invalidate old payload facts and restore the grant before returning
or failing. `notifyOne()` wakes one present waiter and `notifyAll()`
wakes all. Neither saves a signal. See Common LLD, Public value,
ownership and service libraries, for the native identity rule.

## Channel

```ts
import { channel, sendAsync, receiveAsync } from "common:threads";
const jobs = channel<Job>(8);
await sendAsync(jobs.sender, move(job));
jobs.sender.close();
const next = await receiveAsync(jobs.receiver);
if (next !== null) {
    const { value } = move(next);
    run(move(value));
}
```

Keep sendAsync and receiveAsync free. The concurrency contract checks every
instance method for Send. The pending wait belongs to the calling executor.
Only the channel and the shared notification state cross threads.

Use the calls in an async body. On a blocking thread use
`jobs.sender.send(move(job))` and `jobs.receiver.receive()`. A positive
uint32 capacity bounds admitted jobs. Zero fails before creating ends.
An owned job enters once. An empty open channel blocks a receiver. A
full open channel blocks admission while the caller still owns its
input. A receive removes the oldest admitted job and returns Received<T>.
An item containing null differs from null at drained close. There is
no order guarantee between competing waiters. Do not add a Clone or
Send bound for a local exchange. Normal transfer checks still
reject sending a thread-bound job queue to a worker.

One end owns each direction. Move the end or keep it in Rc for local use or Arc for another thread. Closing or dropping a sender stops admission and preserves accepted
jobs. Closing or dropping a receiver rejects sends, detaches buffered
jobs and releases them outside the lock. Close is idempotent. Wake
both sides. A waiting send that loses to close fails and releases its
unaccepted input once. A completed receive owns the removed item.

**Ownership across admission.** In `threads/channel.ts` the waiting
send owns T directly. On rejection, failure or cancellation the guard
ends before the send releases the unaccepted value. On admission transfer
the value once into `Inbox<T>`. On removal the receive owns it through
notification until it returns the item. A failed notification releases
the removed value outside the guard. For an open T the compiler checks
the completion duty at the closed use as for the list storing the item.
Never allocate a separate container to discharge that obligation.
A delivered item containing null remains distinct from end of input.

In `threads/inbox.ts`, decide admission before taking ownership, under
the caller's guard. The channel rechecks closed and full after each
wake. In `executor/posts.ts` ignore a retired port and reject a full
inbox as a host error. Only then transfer to the private FIFO. Its
insertion reports the empty transition. Numeric tickets stay unboxed.
No rejection route may discard an unconstrained owned parameter.

One mutex serializes close, enqueue, removal and waiter changes.
Block with `changed.wait(guard)` on that mutex in a predicate loop.
Use separate reader and writer conditions. A change signals the other
direction. Close signals all. No guard crosses an await. JavaScript
raises an error on a wait that would block its only thread. Its async path posts a ticket to the waiting executor. Refuse a reached unsupported slot scope at
provider selection, including cross-isolate process storage. Merely
importing the module requires no worker or blocking wait.

Async operations first try the queue. On contention create an owner
wait through task.suspend before exposing its notification. Recheck
under the channel mutex. Install one cancellable registration only
if still blocked. If the wait has become unnecessary, post its ticket
after unlocking and await the task without adding a registration.
Detach the matching registrations under the mutex
and notify after unlock. Retest after waking. A cancelled task unlinks
its own entry even during close. Leave other subscriptions live. Drop
an unaccepted job on cancellation. Never withdraw an accepted job.

## Queue and ticket ownership

| Existing use | Decision |
| --- | --- |
| executor/posts Port and Inbox | Replace their private storage and admission with the channel FIFO and close protocol for uint64. Preserve the port binding as the wake adapter. The executor admits a whole ready batch and cannot sleep waiting for itself to free capacity. Use the list limit internally. Wake once on empty to nonempty. Retire atomically with the last empty check. |
| executor/broker | Use the same post port for channel notifications in a separate ticket domain from frame posts. Reuse Book allocation and the existing wake reader. Store the callback only on the owner. A foreign post carries only the port and id. Remove once on delivery, detach, shutdown or failure. A late id is inert. A post registration alone keeps the reader available, including on .NET. No extra poller or wake pair. |
| executor/turns Frame, Subscription, ready, microtasks, deadlines | Keep. Frame id deduplication, per-turn order, claim accounting, timer cancellation and callback release belong to the scheduler. |
| executor/broker Ticket and executor/wait Interests | Keep. A descriptor direction has a generation, lease and cancellation independent of job readiness. |
| collections/queue Queue | Keep as the unsynchronized FIFO inside one owner or one lock. It never parks, posts or closes. |
| network/turns Queue and Ticket | Keep. They grant a turn and remove cancelled contenders by number. No payload crosses to a consumer. |
| events/registry Ticket, warnings and events/list | Keep. Listener removal, ordered snapshots and warnings use subscription identities and synchronous delivery. |
| tasks/completion Wake and streams/wait Waiters | Keep. A wake latches one signal. A wait can subscribe to two broadcast lists with one detach. Neither transfers an item. |
| streams/bytes ByteQueue, streams/input, stream/port Jobs | Keep. Byte ranges allow partial reads. Jobs holds one cancellable file operation, without a work queue. |
| http2/session pending, waiting, writers, frames and events | Keep. One protocol owner orders headers, scheduling, window credit and events under session rules. |
| process/rooms and process/ports | Keep. Broadcast membership, handle transfer and OS framing have external peers. |
| Node providers' event queues, stream WaitTicket and WriteQueue, readline Lines and OutputQueue | Keep. Synchronous emit cannot block for a consumer. Byte accounting, write callbacks and line editing each have independent ordering and close rules. |
| GPU queues and completion marks | Keep. Device submission and fences order work on a device. They do not deliver an owned host item. |

Exercise capacity one with a pending second send, read after sender
close, receiver abandonment, both empty and full cancellation, and
a posted wait during retirement. Check nullable and move-only jobs.
Check scope aliases, retry after recursion, shutdown and late
notifications. Keep a blocking-only program separate from the
JavaScript async case.

### Selecting the waiter on JavaScript

Both forms of `threads/notice` re-export `Condvar` from `common:mutex`
as `Gate`. Each direction owns one condition for the channel mutex.
On JavaScript the wait set remembers its first lock and a blocking wait
fails with the grant held. A notification saves no signal.
A reached scope call remains unsupported even with an unused body.

A notice carries only the owner's port and a non-reused ticket. Keep
the resume action on its executor. Native executors register it with
the broker. On JavaScript use the loop's existing subscription table
and ticket space. The notification needs no additional liveness claim.
An incoming ticket queues the corresponding frame or signals the
subscription once. Remove the subscription before invoking its action
outside the mutex. Detach retires an undelivered ticket. A late or
repeated post cannot wake a subsequent wait. Exercise both directions
blocked in turn, cancellation after a post and a separate blocking receive.
