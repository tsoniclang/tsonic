## js:globals

`AbortController` and `AbortSignal` implement `Copyable`. Storing a
second owner of a controller or its signal requires `copy(controller)`
or `copy(controller.signal)`. Each owner refers to the same state.
A read input borrows that state. On JavaScript the private native
handle identifies the platform object. On Mojo the owners share the
Tsonic state. Dropping a controller without aborting leaves any other
signal owner listening. A timeout can still complete independently.
An abort subscription does not deliver a fabricated event when its
source disappears.

### Cancellation

```ts
export class AbortController implements Copyable {
    constructor();
    readonly signal: AbortSignal;
    abort(this: mut<AbortController>): void;
    abort(this: mut<AbortController>, reason: string): void;
}

export class AbortSignal implements Copyable {
    constructor(handle: NativeAbortSignal);
    static abort(): AbortSignal;
    static abort(reason: string): AbortSignal;
    static timeout(milliseconds: uint32): AbortSignal;
    static any(signals: Slice<AbortSignal>): AbortSignal;
    aborted(): boolean;
    reason(): string | null;
    throwIfAborted(): void;
    onAbort(
        this: mut<AbortSignal>,
        listener: owned<() => void>
    ): EventSubscription;
}
```

```ts
// src/abort/handles.ts (internal handle, not exported from globals.ts)
export declare class NativeAbortSignal implements ImplicitlyCopyable {
    private constructor();
}
```

`EventSubscription` is the shared type declared in `events.md`. The
`AbortController` constructor creates its platform controller and wraps the
controller signal in `AbortSignal` through the typed internal handle.

**Behavior.** `abort()` changes the signal to aborted once, records the reason
text (empty when omitted), and calls every current listener once. Later
listeners added to an aborted signal are not called. `reason()` is `null`
before abort. `AbortSignal.abort()` returns an already aborted signal.
`AbortSignal.timeout` aborts after the delay with reason `TimeoutError` and
follows the timer delay rules in `timers.md`: zero uses the native minimum
delay, and a delay above 2147483647 schedules a one-millisecond timer with
a `TimeoutOverflowWarning` from Node. `AbortSignal.any` returns a signal that aborts when the
first input signal aborts, with that signal's reason text. An already aborted
input makes the result aborted immediately with the first aborted input's
reason. Empty input returns a signal that never aborts. `throwIfAborted()`
throws `Error` with message `AbortError` or `AbortError: <reason>` when
aborted, and does nothing otherwise. `EventSubscription.close()` is idempotent
and removes the listener.

**Ownership and errors.** `AbortController` and `AbortSignal` are handles with
no explicit close. Copies name the same controller or signal. `abort` is the
operation that changes state and never fails. Listeners are owned callbacks
called on the program thread. They must not capture or move a loan across the
callback boundary. The subscription closes before the callback runs. Each listener error goes
to the shared `subscriptions/report` operation after dispatch. `AbortSignal.timeout` returns a signal whose timer is not
cancelled by closing a subscription. It does not keep the program alive.
If other work keeps the loop running, the timer fires at its deadline.
`AbortSignal.any` reads the input slice synchronously. The returned signal owns
its platform composition handle, input signals keep their existing owners, and
no extra subscription or listener list is added. The platform releases the
dependency links when the derived signal aborts or its inputs are no longer
reachable.

A native listener token owns one retained callback. The signal clears
the token before dispatch and ends the callback on return or failure.
Closing its subscription first removes the platform listener and ends
the callback without delivering it. Neither path can run it again.

**JavaScript implementation.** `abort.mjs` calls global `AbortController`,
`AbortSignal`, its `abort`, `timeout` and `any` operations. It returns typed
native handles for controller and signal objects and one native removal token
for a listener. The token is passed through the internal
`src/subscriptions/handle.ts` handle so the returned object is the shared pure
Tsonic `EventSubscription`. Its rules state listener callbacks are owned, called
later once, on the program thread, with native error handling. Signal queries
do not fail. An aborted reason is the supplied string or a timeout
exception with its name. The platform removes a once listener before
invocation. The token releases the listener and signal then, or when an
active subscription closes. Its shared closed flag allows one removal.
`throwIfAborted` may fail with the documented message.

**Omissions.** `onabort` as a writable property is replaced by `onAbort`. A
custom abort reason type is not exposed because Tsonic signals carry no
unconstrained value. No second subscription type is defined for composite
signals, because `AbortSignal.any` uses the platform composition operation and
does not create a Tsonic listener list.

A shared client tests timeout delivery before `main` returns and
checks that a long timer is pending. The JavaScript host test checks
Node's distinct timeout overflow behavior after return.

**Installed clients.** In `contract/cases/abort`, `exit.ts` ends with a pending minute-long signal and `live.ts` observes the timeout while waiting for another timer. `reason.ts` checks the result and `listener-error.ts` checks dispatch. The error client checks that the later listener runs and the program then exits with an uncaught listener failure.

**Required checks.** abort before, listener close, timeout, timeout too large,
throw if aborted, reason recorded, any first reason, any already aborted, any
empty.

### Files of abort

- `contract/cases/abort/exit.out`, `contract/cases/abort/exit.ts`
- `contract/cases/abort/live.out`, `contract/cases/abort/live.ts`
- `contract/cases/abort/release.out`, `contract/cases/abort/release.ts`
- `contract/cases/abort/return-error.out`, `contract/cases/abort/return-error.ts`
- `contract/cases/abort/listener-error.out`, `contract/cases/abort/listener-error.ts`
- `contract/cases/abort/reason.out`, `contract/cases/abort/reason.ts`
- `src/abort.mjs`, `src/abort.rules.json`, `src/abort.ts`
- `src/abort/handles.rules.json`, `src/abort/handles.ts`
