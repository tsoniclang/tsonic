## js:globals

### Console

Text output helpers take zero or more strings and no callbacks.

```ts
export class console {
    private constructor();
    static log(...parts: Slice<string>): void;
    static error(...parts: Slice<string>): void;
    static warn(...parts: Slice<string>): void;
    static info(...parts: Slice<string>): void;
    static debug(...parts: Slice<string>): void;
    static trace(...parts: Slice<string>): void;
    static assert(condition: boolean): void;
    static assert(condition: boolean, text: string): void;
    static count(): void;
    static count(label: string): void;
    static countReset(): void;
    static countReset(label: string): void;
    static time(): void;
    static time(label: string): void;
    static timeLog(): void;
    static timeLog(label: string): void;
    static timeEnd(): void;
    static timeEnd(label: string): void;
    static group(...parts: Slice<string>): void;
    static groupCollapsed(...parts: Slice<string>): void;
    static groupEnd(): void;
    static dir(text: string): void;
}
```

**Behavior.** Text output methods join their string parts with one space and
write one line feed. `log()` writes a single line feed. `info`, `debug` and
`log` write to standard output. `warn`, `error`, `trace`, failed `assert` and
console warnings write to standard error. `assert` writes the text when
`condition` is false and nothing when true. Without text it writes the platform
assertion line. The forms with no label use the platform default label for
`count`, `time`, `timeLog` and `timeEnd`. Counters start at 1 and print
`<label>: <count>`. `time` starts a labelled timer using the platform
monotonic clock. `timeLog` prints an intermediate duration and `timeEnd`
prints the final duration and removes the label. Duplicate labels and end
without start print the platform warning on the error output. `group` and
`groupCollapsed` indent grouped output and `groupEnd` ends one level. `dir`
writes a text value in compact text form. Output is line-buffered by the
platform.

**Ownership and errors.** Methods read strings, slices of strings and boolean values.
They retain no text, call no program callback and fail only if the platform
output write fails, reported as a platform error. Console label state belongs
to the platform console and ends with the process.

**JavaScript implementation.** `console.mjs` calls the platform `console` and its
standard output and error sink. `console.rules.json` states thread program, no
input retention, non-reentrant, non-failing except output errors, and no
callback inputs. Counters, timers and groups live in the platform console.

**Omissions.** `console.table` needs reflection over arbitrary object shapes
and is omitted. `console.clear` has no terminal-independent platform operation.
`console.profile`, `profileEnd`, `timeStamp` and inspector-only methods are
diagnostic probes, not portable output. Format-string substitution (`%s`,
`%d`) is omitted. Callers build text before writing.

**Tests.** `contract/cases/console/lines.ts` covers text and newlines.
`operations.ts` checks variadic output, groups, counters, assertions and both
channels. Check both group forms with and without labels. `timing.ts` checks
default and named timers and the trace prefix with and without a message.

### Files of console

- `contract/cases/console/lines.out`, `contract/cases/console/lines.ts`
- `contract/cases/console/operations.err`, `contract/cases/console/operations.out`, `contract/cases/console/operations.ts`
- `contract/cases/console/timing.out`, `contract/cases/console/timing.ts`
- `src/console.mjs`, `src/console.rules.json`, `src/console.ts`
