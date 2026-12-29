## node:timers/promises

See [timer signatures](../scope.md#nodetimerspromises). Wait with `await setTimeout(5)` for a delay in milliseconds or `await setImmediate()` for the next turn. An interval returns an asynchronous sequence of tick counts. Delivery can be late. No callback runs synchronously during scheduling.

`TimerOptions.ref` determines whether a pending wait keeps the JavaScript event loop alive. The default is a referenced wait. Closing an interval sequence releases its timer, including when iteration ends early. A one-shot task owns its pending wait. Run the completion only once and release its registration when it fires or is cancelled.

Use `js:timers` for callback handles. Check delay and tick order, early break, completion, ref and unref, failed callbacks and repeated cancellation. Keep callback lifetime independent of the task used to wait for a result.

### Files of timers

- `../test/cases/timers/lifetime.out`, `../test/cases/timers/lifetime.ts`
- `../test/cases/timers/cancellation.out`, `../test/cases/timers/cancellation.ts`
- `../test/cases/timers/handles.out`, `../test/cases/timers/handles.ts`
- `../test/cases/timers/task-queue.out`, `../test/cases/timers/task-queue.ts`
- `../test/cases/timers/ticks.out`, `../test/cases/timers/ticks.ts`
- `../test/cases/timers/wait.out`, `../test/cases/timers/wait.ts`
- `../test/cases/timers/nested.out`, `../test/cases/timers/nested.ts`
- `src/timers/promises.ts`
- `src/timers/wait-host.js`, `src/timers/wait-host.d.ts`, `src/timers/wait.ts`
