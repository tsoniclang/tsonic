## js:console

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

**Ownership and errors.** Join input parts in Tsonic. The only host
entry in `./console/output.js` returns the current console. Call its
methods with that receiver. Preserve omitted arguments, including an
empty group and the default count label. Counters, timers, groups and
the two sinks stay on that object. Read the interface from the ordinary
declaration. A host getter or call can fail or reenter. No callback or
borrowed slice crosses this boundary.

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
- `src/console/output.js`, `src/console/output.d.ts`, `src/console.ts`
- `contract/cases/console/calc.out`, `contract/cases/console/calc.ts`
- `contract/cases/console/csv.out`, `contract/cases/console/csv.ts`
- `contract/cases/console/history.out`, `contract/cases/console/history.ts`
- `contract/cases/console/pipeline.out`, `contract/cases/console/pipeline.ts`
- `contract/cases/console/repository.out`, `contract/cases/console/repository.ts`
