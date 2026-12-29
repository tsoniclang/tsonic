## js:timers

See [public declarations](../scope.md#timersts).

Pass an owned callback to `setTimeout`, `setInterval` or `setImmediate`. A timeout and immediate run once. An interval repeats until cancellation. The callback runs on the program thread. The registration retains it until completion or cancellation, including a cancellation inside the callback. Release it after any active invocation finishes. An uncaught callback error follows the program error route.

`timer.cancel()` is idempotent. `timer.cancelled()` distinguishes explicit cancellation from normal completion. `timer.isClosed()` reports either. Refresh only a pending timer. On JavaScript, `ref()`, `unref()` and `hasRef()` control whether a pending timer keeps the process alive. A closed handle cannot be restarted. A zero delay schedules a later turn. Node clamps delays above 2147483647 and emits its overflow warning.

`queueMicrotask` schedules a single callback before the next timer turn. For example, registering a timeout and then a microtask in one call runs the microtask first.

Check callback order, refresh, ref flags, nested scheduling, release on exit or error and self-cancellation.

### Files of timers

- `contract/cases/timers/callback-error.out`, `contract/cases/timers/callback-error.ts`
- `contract/cases/timers/self-cancel.out`, `contract/cases/timers/self-cancel.ts`
- `contract/cases/timers/release.out`, `contract/cases/timers/release.ts`
- `contract/cases/timers/lifetime.out`, `contract/cases/timers/lifetime.ts`
- `contract/cases/timers/nested.out`, `contract/cases/timers/nested.ts`
- `src/timers/host.js`, `src/timers/host.d.ts`, `src/timers.ts`
- `src/timers/handles-host.js`, `src/timers/handles-host.d.ts`, `src/timers/handles.ts`
