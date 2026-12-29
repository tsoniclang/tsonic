## node:console

A Console formats text through node:util and writes to configured streams. For example, `const log = new Console(null)` selects the process writers. Each instance has independent counts, timers and indentation. For synchronous standard messages import `console` from `js:console`.

See [Console signatures](../scope/host.md#nodeconsole).

### Behavior and contract

- `Console` writes to the supplied shared `Writable` writers: `log`, `info`, `dir`, `group` and `time*` go to `stdout`; `warn`, `error` and `trace` go to `stderr`. A `null` writer selects the process output of that kind through `node:process`'s `WriteStream.writable()`. Message methods append a newline. Use the writer directly for raw output. Output is formatted by the text formatter in `src/console/format.ts`: parts are combined with `node:util`'s text format, so `%s`/`%d`/`%i`/`%f`/`%o`/`%O`/`%%` work for text parts and extra parts are space-separated. There is no arbitrary object inspection and no `%j` JSON formatting.
- Every writing method returns `Task<void>` because the shared writer's `write` returns `Task<void>`; the task completes after the write is delivered. The `...parts: Slice<string>` inputs are formatted synchronously to form the line before the returned task is created, so no slice is borrowed across an await. `Console` never throws before returning a task. With `ignoreErrors: true` (also the default), a writer failure is swallowed inside the task and the task resolves; with `false`, the task fails with the writer's Node code at the start of the message. `Console` never closes a caller-supplied writer; the default process writers never close process-wide stdio.
- `colorMode` is `"auto"`, `"always"` or `"never"`; `null` means Node's default `"auto"`. Other text fails at construction with `ERR_INVALID_ARG_VALUE`. `auto` inserts colours only when the destination is a terminal; with text-only parts, colour is applied where Node's formatter colours an inspected value, and plain text is otherwise unchanged.
- `assert(condition, message, ...parts)` writes an `Assertion failed` line to `stderr` when `condition` is false and nothing when true; even empty text keeps the `Assertion failed: ` prefix when supplied. An empty trace prints `Trace`. `count` increments and writes the current count; `countReset` resets an existing counter to zero. A missing counter produces a process warning. `group`/`groupEnd` add and remove an indentation level. `time` records a monotonic start with no output; `timeLog` writes the elapsed milliseconds plus optional formatted text; `timeEnd` writes the elapsed time and removes the timer. Starting the same timer twice preserves its start. Duplicate starts and missing labels in `timeLog` and `timeEnd` emit a process warning. A missing label writes no line to the console and the task succeeds. `clear` writes Node's clear output to the writer.
- `trace(message, ...parts)` writes `Trace: <message>` to `stderr`; no platform stack trace is read or printed. `dir(message)` writes the text representation to `stdout`.
- Each explicitly constructed Console has independent state. Formatting,
  grouping, counter updates, time arithmetic and writer error handling belong
  to Tsonic. A pipe receives no clear sequence. Import has no side effects.
- Errors are `Error` values whose message starts with the Node code. No `any`, no raw console object and no platform stream type appears in the form.

### Omissions

- Arbitrary object formatting and `%`-inspection of objects in `console.log`/`console.dir`: the form takes text parts; programs use `node:util`'s typed `format`/`inspect` before calling `Console`.
- `console.table`, `console.profile`, `console.profileEnd`, `console.timeStamp` and `console.context`: table formatting, profiling and timestamps bind to V8/diagnostic tooling and are not portable.
- `Console` constructor's `'use strict'` colour string, `inspectOptions`, `groupIndentation` and `Console` as a callable without `new`: arbitrary formatting options are omitted; the class exposes the portable fields above.
- `console.trace` stack frames: stack introspection is not part of the portable form; the text line is still written to `stderr`.
- `console.clear` on non-TTY output: the wrapper follows Node's clear output; programs that capture deterministic text should not call it.
- A default export object and a callable Console are outside the typed API.

### Tests

Installed cases in contract/cases/console cover two independent consoles,
the shared defaults, custom streams, both output channels, explicit and
ignored failures, formatting, colors, grouped multiline output, counter
reset, timer removal and clearing on a pipe. The custom console client checks the exact warnings for absent labels and a duplicate timer.

The default client checks the exact text on both channels. The two
lines for the running timer have the label, elapsed milliseconds and
three fractional digits. The log includes the formatted message. The
end time is at least the logged time. The runner compares the elapsed
values and removes only these two variable lines from the fixed output.

Check an empty group stack, automatic colors on pipes, timing with and
without extra parts, and the clear sequence on a real terminal. Elapsed
times come from the nondecreasing monotonic clock and need no clamping.

### Files of console

- `contract/cases/console/default.out`, `contract/cases/console/default.ts`
- `contract/cases/console/errors.out`, `contract/cases/console/errors.ts`
- `contract/cases/console/groups.out`, `contract/cases/console/groups.ts`
- `contract/cases/console/timers.out`, `contract/cases/console/timers.ts`
- `contract/cases/console/writers.out`, `contract/cases/console/writers.ts`
- `src/console.ts`
- `src/console/format.ts`
- `src/console/state-host.js`, `src/console/state-host.d.ts`, `src/console/state.ts`
