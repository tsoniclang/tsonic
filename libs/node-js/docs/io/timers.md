## node:timers/promises

See [timer signatures](../scope.md#nodetimerspromises). Wait with `await setTimeout(5)` for a delay in milliseconds or `await setImmediate()` for the next turn. An interval returns an asynchronous sequence of tick counts. Delivery can be late. No callback runs synchronously during scheduling.

`TimerOptions.ref` determines whether a pending wait keeps the JavaScript event loop alive. The default is a referenced wait. Closing an interval sequence releases its timer, including when iteration ends early. A one-shot task owns its pending wait. Run the completion only once and release its registration when it fires or is cancelled.

Use `js:timers` for callback handles. Check delay and tick order, early break, completion, ref and unref, failed callbacks and repeated cancellation. Keep callback lifetime independent of the task used to wait for a result.

### Files of timers

- `contract/cases/timers/lifetime.out`, `contract/cases/timers/lifetime.ts`
- `contract/cases/timers/cancellation.out`, `contract/cases/timers/cancellation.ts`
- `contract/cases/timers/handles.out`, `contract/cases/timers/handles.ts`
- `contract/cases/timers/task-queue.out`, `contract/cases/timers/task-queue.ts`
- `contract/cases/timers/ticks.out`, `contract/cases/timers/ticks.ts`
- `contract/cases/timers/wait.out`, `contract/cases/timers/wait.ts`
- `contract/cases/timers/nested.out`, `contract/cases/timers/nested.ts`
- `src/timers/promises.ts`
- `src/timers/wait-host.js`, `src/timers/wait-host.d.ts`, `src/timers/wait.ts`
