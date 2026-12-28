# node:events

## node:events

```ts
export class EventSubscription {
    constructor(remove: owned<() => void>);
    close(): void;
    isClosed(): boolean;
}

export class EventEmitter<T extends Copyable> {
    constructor();
    on(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>;
    addListener(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>;
    once(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>;
    prependListener(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>;
    prependOnceListener(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>;
    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>;
    emit(event: string, value: T): boolean;
    emitError(error: Error): boolean;
    removeAllListeners(): void;
    removeAllListeners(event: string | null): void;
    listenerCount(event: string): uint32;
    eventNames(): string[];
    getMaxListeners(): uint32;
    setMaxListeners(count: uint32): void;
}

export function once<T extends Copyable>(emitter: EventEmitter<T>, event: string): Task<T>;
export function on<T extends Copyable>(emitter: EventEmitter<T>, event: string): AsyncSequence<T>;
export function listenerCount<T extends Copyable>(emitter: EventEmitter<T>, event: string): uint32;
export function eventNames<T extends Copyable>(emitter: EventEmitter<T>): string[];
export function getMaxListeners<T extends Copyable>(emitter: EventEmitter<T>): uint32;
export function setMaxListeners<T extends Copyable>(emitter: EventEmitter<T>, count: uint32): void;
export function defaultMaxListeners(): uint32;
```

`T` is the payload of one event name and is bounded by `Copyable`. Each listener receives a copy made by `copy(value)`. A `Copyable` handle keeps the identity of its resource. A move-only handle requires a typed subscription from its owner. Events with no payload use `EventEmitter<null>`. Heterogeneous payloads on one emitter are an omission below.

### Ownership and dispatch

The portable implementation in `src/events.ts` uses the described process warning operation through `src/events/warning.ts`. The private wait primitive and transport adapter provide native waiting, callback observation and coded errors. The portable emitter uses the wait primitive only.
EventSubscription owns one removal callback and calls it at most once. Its
closed state is observable even after an error. A registration holds a
strong reference to its listener and returns the removable subscription.
Removal must not create a strong ownership cycle. No lock may be held
when calling user code. Snapshot the listeners before dispatch. Remove a
one-shot listener before invoking it so a nested emit cannot call it twice.
Changes to registrations affect the next emission of this portable
emitter. A subscription to a native source has a stricter lifetime.
Closing it removes the callback immediately. An invocation in progress
finishes, and no further call starts, even in the same dispatch. The
source can therefore release an idle callback at close without retaining
a native resource for a pending notification. Dispatch is synchronous
in list order. A prepend puts its listener first. A thrown error stops it and propagates. With no
error listener, `emitError` throws its input. Return false for an ordinary
event with no listeners.

The default listener warning threshold is ten. Each emitter owns its
threshold. Zero disables the warning. The map has no empty lists after a mutation, so each key names a live event.
The first registration beyond the
threshold emits `MaxListenersExceededWarning` once per list. Removing the last
listener resets the warning. No mutable module state exists in Tsonic.
The module-level setter with no emitter is excluded for that reason.
The asynchronous helpers subscribe once per waiter or sequence, use a
single pending task per consumer, and unsubscribe on failure, return or
early close. A private Wake supplies the pending wait. No timer polling is needed.
For a named event other than `error`, Node's `events.once` also installs
an error listener and rejects its promise if the emitter reports an error.
Tsonic separates `onError` and `emitError` from payload listeners.
`once(emitter, name)` registers only for `name`. An error reported through
`emitError` follows that separate channel and leaves the waiter pending.

### Omissions
- `off`, `removeListener`: listener identity comparison is not available for owned function values and would require sharing a function handle; use the returned `EventSubscription.close()`.
- `rawListeners`, `getEventListeners`, `listeners`: handing out stored owned listeners would duplicate a function handle; listeners stay owned by the emitter.
- `EventEmitter.captureRejections`, `captureRejectionSymbol`, `errorMonitor`, `EventEmitterAsyncResource`: symbols and promise-rejection hooks are not part of the form (design section 4, no `Symbol`/subclass/prototype); no program need.
- `EventEmitter` target as a base class and custom event maps: no subclassing; heterogeneous event payloads on one emitter would need a typed event-map language feature (compiler request: generic classes over a map of event names to payload types).
- `addAbortListener`, `setMaxListeners` options with `AbortSignal`: no abort-signal type in the form; cancellation is `EventSubscription.close()`.
- Error payload as a generic `T`: `Error` is not `Copyable`; the dedicated `onError`/`emitError` channel keeps Node's throwing semantics without a shared or borrowed error value.
- Move-only payloads cannot supply each listener with a copy. Their owners provide concrete subscription methods.

**Installed clients.** `contract/cases/events/` contains `dispatch.ts`, `errors.ts`,
`life.ts`, `nested.ts`, `once-task.ts`, `order.ts`, `register.ts`, `release.ts`, `remove-during.ts`
and `sequence.ts`.

**Required checks**

- two listeners, registration order, boolean results.
- once fires once; close before emit suppresses listener; double close.
- emit propagates the thrown error and later listeners do not run.
- a listener closed during the current emit still runs in that call and not in the next.
- removeAllListeners with a name and with `null`; listenerCount and eventNames.
- set/get max, zero unlimited, default value and warning count. The error
  event checks both the installed warning listener and the platform warning type.
- `emitError` with no listener throws the same error; with listener returns true.
- Each `once(emitter, "ready")` waiter removes its registration on delivery.
  On JavaScript, releasing a pending Promise leaves the registration
  active. On Mojo, dropping a named pending task removes that registration.
- `for await` over payloads, early break removes listener, queued payloads keep their order.

### Waking a task

`src/events/wake.ts` is private to the package. Its native operations
live in `src/events/wake.mjs` and `src/events/wake.rules.json`. The
private names NativeSignal, nativeSignal, nativeWait and nativeWake
are exported only within this private module. The shared Mojo
network and streams implementations import the same four names.
Only the private factory creates a signal. JavaScript uses a promise
for one wait. The portable Wake owns the early signal and single-waiter policy.

```ts
export class Wake implements Copyable {
    constructor();
    wait(): Task<void>;
    wake(): void;
}
```

One outstanding wait is allowed. A second fails with ERR_INVALID_STATE.
One or several calls to wake before wait satisfy exactly the next wait.
After a wait settles the signal is reusable. Its guard detaches only
its own outstanding waiter. A late close cannot remove a newer waiter.
Dropping a JavaScript promise cannot remove a registration. The common
client verifies removal after both one-shot waiters have received a word. Event payloads and ordering remain in the caller's Tsonic storage.
Test wake before and after wait, two wakes, overlapping waits, close and reuse.

### Reentry and release

The emitter wraps shared listener state. Take a short guard only to change
registration data or to snapshot the active registrations. Release it before
dispatch. A subscription holds a weak reference and a registration identity.
On close remove that registration immediately, including the stored callback.
Only snapshots in progress may keep it alive. Clear the one-shot registration
before calling it. A nested emit can consume a one-shot listener that also
appears in an outer snapshot. Its shared fired flag prevents a second call.
An ordinary removal leaves existing snapshots intact. Each list
shares one immutable snapshot between emissions. Build it in order on
first use. Adding or removing a registration invalidates that snapshot
while every listener still has an owner in the list. Detach removed
owners under the lock and release them after unlocking. An emission
uses one map lookup to find a saved snapshot. It takes one snapshot
reference under a single guard, then borrows every
registration directly. It takes no guard and copies no registration
per listener. Test addition, self-removal and removal of another
listener during delivery, including a nested emission.

Error subscriptions are persistent. Emit the snapshot in order, outside
the lock. Only ordinary named events need a one-shot claim and removal.
Check warning and removal on the dedicated error channel.
Closing the error subscription twice removes the listener once. The next
error with no listener is thrown.

The native transport adapter supplies `finishOnce` for a wait on several
events. The first completion removes the listeners before resolving or
rejecting. Further completions have no effect. The calling module owns
the event list, success condition and error selection.

A subscription may outlive its emitter. Closing it twice then does
nothing. Test two queued events followed by one emitted during the wait.
Allow a turn of the event loop between buffered delivery and the next
notification. A wait either consumes a signal or installs one non-null handle.

### Kept callbacks

Use one copy of the globals-js `src/subscriptions/kept.mjs` helper in
`src/events/kept.mjs`. Compare the pin in the platform test. It owns the
actual supplied callback, even when the source also needs an argument
adapter. Detach immediately. End once after the last active call has
returned, including a throw or self-removal. Final source events and
failed registration must also end retained callbacks. An end failure
uses the invocation error channel. JavaScript cannot guarantee release
when the program exits while a callback is still attached.

The task observer holds its failure callback until success, failure or
abandonment. The end of that callback follows the same error path as
invocation. A removable native registration ends when detached.
A Tsonic emitter still dispatches its in-progress snapshot.

Reusable sources offer a private `holdListeners()` on the native handle.
The Tsonic wrapper stores its returned action in a private `ListenerHold`.
Its `@drop` calls the action exactly once. A source with multiple wrappers
ends its registrations at release of the last wrapper. A connection close
can be followed by a new connection or listen on the same object. Each
subscription can still detach independently. A one-use source instead
names its terminal condition at attachment.

`events/transport.mjs` keeps the registrations and outstanding handler
count on their source. The typed `observeServer`, `observeSocket` and
`observeRequest` names use the same observer. It retains the error
registrations until both the source ends and the last started task
settles. Detaching a subscription directly takes effect even then.
A task observer installs a continuation and cannot fail or call back
synchronously. Holding the registration set only stores a reference.
Ending it can release captures, so their failures follow the native
callback error channel.

For an EventTarget use its add and remove operations. For an emitter
use on and removeListener. The same kept registration owns both forms
of detachment. Message ports deliver a MessageEvent with its transferred
ports. A broadcast channel has no terminal event, so its own close
ends its group. A server that receives callbacks in its constructor
can register them with the group before its first wrapper is made.
The first wrapper takes the first reference. An option callback ends
with that group.

The `register.ts` client installs a second one-shot listener from
inside the first. Only the next dispatch can reach that listener.

### Files of events

- `contract/cases/events/life.out`, `contract/cases/events/life.ts`
- `contract/cases/events/dispatch.out`, `contract/cases/events/dispatch.ts`
- `contract/cases/events/errors.out`, `contract/cases/events/errors.ts`, `contract/cases/events/errors.warnings`
- `contract/cases/events/nested.out`, `contract/cases/events/nested.ts`
- `contract/cases/events/once-task.out`, `contract/cases/events/once-task.ts`
- `contract/cases/events/order.out`, `contract/cases/events/order.ts`, `contract/cases/events/order.warnings`
- `contract/cases/events/release.out`, `contract/cases/events/release.ts`
- `contract/cases/events/remove-during.out`, `contract/cases/events/remove-during.ts`
- `contract/cases/events/sequence.out`, `contract/cases/events/sequence.ts`
- `contract/cases/events/register.out`, `contract/cases/events/register.ts`
- `src/events.ts`
- `src/events/kept.mjs`, `src/events/warning.ts`
- `src/events/transport.mjs`, `src/events/transport.rules.json`, `src/events/transport.ts`
- `src/events/wake.mjs`, `src/events/wake.rules.json`, `src/events/wake.ts`
