## js:globals

### Events and subscriptions

```ts
export class EventInit {
    constructor();
    bubbles: boolean | null;
    cancelable: boolean | null;
    composed: boolean | null;
}

export class Event {
    constructor(type: string);
    constructor(type: string, init: EventInit);
    readonly type: string;
    readonly bubbles: boolean;
    readonly cancelable: boolean;
    readonly composed: boolean;
    readonly timeStamp: float64;
    readonly isTrusted: boolean;
    target(): EventTarget | null;
    currentTarget(): EventTarget | null;
    defaultPrevented(): boolean;
    preventDefault(this: mut<Event>): void;
    stopPropagation(this: mut<Event>): void;
    stopImmediatePropagation(this: mut<Event>): void;
    composedPath(): EventTarget[];
    deliver(this: mut<Event>, delivery: Delivery): boolean;
}

export class AddEventListenerOptions {
    constructor();
    once: boolean | null;
    signal: AbortSignal | null;
}

export class EventTarget implements Copyable {
    constructor();
    addEventListener(
        this: mut<EventTarget>,
        type: string,
        listener: owned<(event: mut<Event>) => void>
    ): EventSubscription;
    addEventListener(
        this: mut<EventTarget>,
        type: string,
        listener: owned<(event: mut<Event>) => void>,
        options: AddEventListenerOptions
    ): EventSubscription;
    dispatchEvent(this: mut<EventTarget>, event: mut<Event>): boolean;
}

export class EventSubscription implements Copyable {
    constructor(handle: SubscriptionHandle);
    close(this: mut<EventSubscription>): void;
    isClosed(): boolean;
}
```

`AbortSignal` is declared in `abort.md`.

```ts
// src/subscriptions/handle.ts (internal handle, not exported from globals.ts)
export class SubscriptionHandle implements Copyable {
    constructor(close: owned<() => void>);
    constructor(close: owned<() => void>, closed: Shared<Atomic<boolean>>);
    close(): void;
    isClosed(): boolean;
}

export function closedSubscriptionHandle(): SubscriptionHandle;
```

A handle either creates a closed flag initially set to false or shares
the flag with the source that closes it automatically. Copies share the
flag and cleanup action. `closedSubscriptionHandle()` returns a closed
handle for a source that has already finished.

**Behavior.** Dispatch and cleanup are implemented in Tsonic. `Event` construction accepts any string, including the empty string. Omitted init or
null `EventInit` members use false. `timeStamp` is the `performance.now()` value
at construction. `isTrusted` is false for every event created through the public
constructor. `EventTarget.addEventListener` has a no-options form and an
options form with a real `AddEventListenerOptions` object. It stores one
listener record for the given type and returns one `EventSubscription` that is
the single cleanup handle. Omitted or null `once` means false and omitted or
null `signal` means no signal link. With `once` true the listener runs at most
once: its record is removed before it is called, so it is not called again
even if it throws. With `signal`, an already aborted signal stores no record
and returns an already closed subscription. Otherwise aborting the signal
removes the record and closes the subscription exactly once. The automatic
removals and `EventSubscription.close()` share the same cleanup guard, which
releases the owned listener and closes the signal link once.
`dispatchEvent` runs the current listeners for the event
type synchronously in registration order, with `target` set to the target and
`currentTarget` updated for each call. `preventDefault` marks a cancelable event
as default prevented. A standalone target has no ancestors. `stopPropagation` leaves other listeners
on this target in place. `stopImmediatePropagation` skips them. A second
dispatch of an active event fails with `ERR_EVENT_RECURSION`. `composedPath()` returns a new owned
array containing the current path. `dispatchEvent` returns false when
`preventDefault()` was called on a cancelable event. `EventSubscription.close()`
is idempotent, invokes its typed cleanup handle at most once, removes the
listener, closes any signal link and makes `isClosed()` true.

**Ownership and errors.** `Event` and `EventTarget` are mutable Tsonic values
and have no close duty. `EventSubscription` is the one closeable subscription
handle shared by abort, event targets and WebSocket. Listener records retain
their owned callbacks until the single cleanup runs, whether by `close()`,
`once`, or signal abort. AddEventListener options are read synchronously and
no option object loan is retained. For a `signal` option,
`EventTarget.addEventListener` registers through `AbortSignal.onAbort` and
stores that subscription inside the same cleanup guard, which closes it once.
A listener receives `mut<Event>` only for that dispatch and must not retain the
event or a loan to it. Each listener error is reported as an uncaught exception
after dispatch. Later listeners still run. The return value depends only on
default prevention. The target stays set after delivery. The current target
and path are cleared.

**Implementation.** The target passes a snapshot through the private
`Delivery` type to `Event.deliver`. Only the events module constructs it.
The event owns dispatch flags and exposes no mutable state.
An earlier listener may abort a signal linked to a later listener.
Delivery skips closed subscriptions even if they were open when the
snapshot was taken. Registration installs the signal link before storing
the entry. Each entry holds one copyable dispatch item containing its
callback owner, one-shot flag and subscription. The snapshot copies just
that item. No callback runs between checking the signal and insertion.
The subscription keeps a weak reference to the target so a later close
also succeeds after the target has been released. Each listener
failure goes to `subscriptions/report`, which throws on Node's next tick.
The event implementation has no other platform dependency apart from the clock.
Abort and WebSocket create the typed
`SubscriptionHandle` cleanup through their own bridges and return the shared
`EventSubscription`. An `AddEventListenerOptions.signal` link uses
`AbortSignal.onAbort` and its returned subscription is closed by the event
cleanup guard. The creation timestamp uses the Tsonic `performance.now()`
method. The subscriptions module owns `EventSubscription` and the underlying
handle. Events re-exports the class and `globals.ts` forwards that same class.
Signals can return subscriptions without importing event dispatch.

**Omissions.** `removeEventListener` is omitted because listeners are owned
values moved into `addEventListener`, so the only sound removal path is the
returned subscription's `close()`. The options object exposes only `once` and
`signal`. `capture` and `passive` are omitted because there is no DOM tree.
The returned subscription is the cleanup path, and no separate cleanup option
or callback is added. `CustomEvent<T>` is omitted because an
arbitrary typed detail would either be an unconstrained open type or a borrowed
value escaping its listener. Typed event sources expose concrete event values
and callbacks instead (`WebSocketMessage`, observer lists, typed signal
callbacks). `DOMException` is omitted because Tsonic throws only `Error`.
`AbortSignal` and fetch failures report names and reasons in the `Error`
message. `MessageEvent`, `MessageChannel` and `MessagePort` belong to
`node:worker_threads`. Browser DOM event classes are absent.

**Tests.** The installed programs under `contract/cases/events` and
`contract/cases/subscriptions` check
dispatch and cancellation, once, signal cleanup, redispatch, immediate stop,
empty event types, and exact output and exit status on listener error.

### Retained functions

The native file transfers the function to `keep(callback, report)` in
`src/subscriptions/kept.mjs`. The returned function forwards its receiver,
arguments and result. Call `end()` after the last invocation, including
failure, or at detachment. Calling it again does nothing. The flag `ended`
is visible immediately. The wrapper ignores later deliveries.

Count active invocations, including reentrant calls. An asynchronous
invocation stays active through settlement of its promise. As soon as the
function is ended and the count reaches zero, forget the owned function
before calling its optional `release()`. This also covers a release that
closes its own registration. Route a release error through the supplied
reporter. The default is the same next-tick uncaught error as a failed
listener. The subscription test checks each transition, including
detachment before the first call, nested detachment, both forms of
failure and ordinary and delayed results.

The `register.ts` client installs a second one-shot listener from
inside the first. Only the next dispatch can reach that listener.

### Files of native-subscriptions

- `test/native/subscriptions/kept.mjs`

### Files of subscriptions

- `contract/cases/subscriptions/release.out`, `contract/cases/subscriptions/release.ts`
- `contract/cases/subscriptions/listener-error.out`, `contract/cases/subscriptions/listener-error.ts`
- `contract/cases/subscriptions/signal.out`, `contract/cases/subscriptions/signal.ts`
- `src/subscriptions/handle.ts`
- `src/subscriptions/kept.mjs`
- `src/subscriptions/report.mjs`, `src/subscriptions/report.rules.json`, `src/subscriptions/report.ts`

### Files of events

- `contract/cases/events/combined.out`, `contract/cases/events/combined.ts`
- `contract/cases/events/dispatch.out`, `contract/cases/events/dispatch.ts`
- `contract/cases/events/immediate.out`, `contract/cases/events/immediate.ts`
- `contract/cases/events/listeners.out`, `contract/cases/events/listeners.ts`
- `contract/cases/events/register.out`, `contract/cases/events/register.ts`
- `src/events.ts`
