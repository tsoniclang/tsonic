## node:perf_hooks

The entries module defines private records for the described Performance and IntervalHistogram handles. Their platform objects cannot appear in public inputs. Use direct calls for their operations except where the reader cannot express an option record, a dynamic entry type, a previous utilization value or the detail of an entry. Node owns observer state, filtering of the timeline, timing and histogram collection. Only the callback list needs to filter a stored snapshot.

```ts
export class PerformanceEntry implements Copyable {
    constructor(name: string, entryType: string, startTime: float64, duration: float64, detail: string | null);
    readonly name: string;
    readonly entryType: string;
    readonly startTime: float64;
    readonly duration: float64;
    readonly detail: string | null;
}

export class MarkOptions {
    constructor();
    detail: string | null;
}

export class MeasureOptions {
    constructor();
    startMark: string | null;
    endMark: string | null;
    start: float64 | null;
    end: float64 | null;
    duration: float64 | null;
    detail: string | null;
}

export class PerformanceObserverOptions {
    constructor(entryTypes: string[]);
    entryTypes: string[];
    buffered: boolean | null;
}

export class PerformanceObserverEntryList {
    constructor(entries: owned<PerformanceEntry[]>);
    getEntries(): PerformanceEntry[];
    getEntriesByType(entryType: string): PerformanceEntry[];
    getEntriesByName(name: string, entryType: string | null): PerformanceEntry[];
}

export class PerformanceObserver {
    constructor(callback: owned<(list: PerformanceObserverEntryList) => void>);
    observe(options: PerformanceObserverOptions): void;
    disconnect(): void;
    takeRecords(): PerformanceEntry[];
}

export class EventLoopUtilization {
    constructor(utilization: float64, active: float64, idle: float64);
    readonly utilization: float64;
    readonly active: float64;
    readonly idle: float64;
}

export class Performance {
    constructor(handle: owned<PerformanceHandle>);
    now(): float64;
    timeOrigin(): float64;
    mark(name: string): PerformanceEntry;
    mark(name: string, options: MarkOptions): PerformanceEntry;
    measure(name: string): PerformanceEntry;
    measure(name: string, options: MeasureOptions): PerformanceEntry;
    clearMarks(name: string | null): void;
    clearMeasures(name: string | null): void;
    getEntries(): PerformanceEntry[];
    getEntriesByName(name: string, type: string | null): PerformanceEntry[];
    getEntriesByType(type: string): PerformanceEntry[];
    eventLoopUtilization(): EventLoopUtilization;
    eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization;
}

export class IntervalHistogram {
    constructor(handle: owned<HistogramHandle>);
    enable(): boolean;
    disable(): boolean;
    reset(): void;
    min(): float64;
    max(): float64;
    mean(): float64;
    stddev(): float64;
    percentile(percentile: float64): float64;
}

export function performance(): Performance;
export function monitorEventLoopDelay(): IntervalHistogram;
export function monitorEventLoopDelay(resolution: uint32): IntervalHistogram;
export function eventLoopUtilization(): EventLoopUtilization;
export function eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization;
```

### Behavior and contract

- `performance()` returns the `Performance` facade over Node's `perf_hooks.performance`; its constructor takes the internal handle type from `src/perf_hooks/entries.ts`, and no state is created at import. `now()` is monotonic milliseconds as `float64` with sub-millisecond precision, measured from `timeOrigin()`; `timeOrigin()` is the Unix-epoch origin in milliseconds as Node reports it.
- `mark(name)` records a mark at `now()` with no detail; `mark(name, options)` adds the copied text detail or null detail. `measure(name)` measures from the time origin to the current instant; `measure(name, options)` records a measure between named marks or direct numeric values. In `MeasureOptions`, `startMark`/`endMark` and `start`/`end` cannot both be set for the same endpoint; an unknown mark fails with `ERR_INVALID_ARG_VALUE`; Node checks the duration when it uses one endpoint to calculate the other. A negative duration with an endpoint fails with `ERR_PERFORMANCE_INVALID_TIMESTAMP`. Without either endpoint Node measures from the time origin to now, ignoring even a negative duration. All three fields together fail. Reversed endpoints produce a signed duration. An end earlier than the supplied duration gives a negative start. `detail` is copied text or `null`.
- `mark` and `measure` return `PerformanceEntry` values (not subclasses): a mark has `entryType` `"mark"`, `duration` `0` and its detail; a measure has `entryType` `"measure"`, its `duration` and detail. `getEntries` returns copies ordered by start time then insertion order; `getEntriesByName(name, type)` with `type: null` matches any type; `getEntriesByType(type)` returns matches. `clearMarks(null)`/`clearMeasures(null)` clear all of that kind. Returned arrays and entries are copies; later marks do not change them.
- `PerformanceObserver` registers an `owned` typed callback called later with a `PerformanceObserverEntryList` snapshot; no dynamic object or `Unknown` enters the callback. `observe(options)` passes the list to Node. Unsupported names and an empty list select no entries. The callback receives the common fields of each selected entry. `options.entryTypes` is a copied `string[]`; `buffered` null uses Node's default. `takeRecords()` empties the current queue and returns copies. After `disconnect()`, no callback runs and `takeRecords()` returns an empty array. Observing creates no timer until `observe` is called. A callback exception is an uncaught error on the program thread as in Node; the callback has no error return channel.
- `eventLoopUtilization()` returns a value snapshot of the current process; `eventLoopUtilization(previous)` computes the interval since that snapshot. `utilization` is dimensionless in `[0,1]`; `active` and `idle` are milliseconds as `float64`.
- `monitorEventLoopDelay()` constructs a disabled event-loop delay histogram with Node's default resolution; `monitorEventLoopDelay(resolution)` uses the supplied resolution in milliseconds, passed to Node for validation (`uint32` range is the only wrapper limit). The returned `IntervalHistogram` is a live handle whose constructor takes the internal handle type from `src/perf_hooks/entries.ts`: `min()`, `max()`, `mean()`, `stddev()` return current nanoseconds as `float64`, `percentile(p)` returns the current percentile for `p` in `(0,100]` (out-of-range fails with `ERR_OUT_OF_RANGE`). `enable()` and `disable()` return true on a state transition. Before the first sample or after reset, the mean and standard deviation are NaN. Reading does not stop monitoring.
- Errors are ordinary `Error` values whose message starts with the Node code. Byte inputs are absent; values are text, numbers or typed value classes.

### Omissions

- `PerformanceMark` and `PerformanceMeasure` subclasses and `PerformanceEntry.toJSON()`: the form has no subclass or prototype hooks and no object-tree JSON serialization; the common `PerformanceEntry` value carries every portable field including `detail`.
- Entry-specific payloads beyond the common fields need dynamic records outside the typed form. The list overload takes entry type names directly. The single-type form and host discovery of supported types are outside this interface.
- `histogram` (the Node HDR histogram object with bucket iteration): it is a platform handle; `IntervalHistogram` exposes the fixed live statistics and enable/disable/reset methods as typed functions.
- `PerformanceNodeTiming`, `timerify`, `performance.measureMemory`, GC observer and `perf_hooks.constants`: node timing phases and diagnostic constants are host-defined records, `timerify` would need a generic callable wrapper over arbitrary signatures without `Unknown`, and memory/GC observation belongs to `v8`, excluded by `docs/scope.md`.
- `mark`/`measure` with non-text `detail` objects: the form has no arbitrary object value, so only copied text detail is carried.
- `performance` as a module-level value object and `IntervalHistogram` fields as frozen constructor copies: the form turns run-time values into functions/methods and a constructor snapshot of live handles would be stale.

### Tests

Check record constructors,
option values, monotonic time and
origin, marks and measures with and without options, detail copies,
named and numeric endpoints, missing names, conflicting inputs and
signed results. Exercise query order and filters, copying and both clear
operations. Check observer delivery, queue draining, disconnect and
empty, mixed and unknown filters. Compare utilization with and without previous snapshots.
Check both histogram resolutions, live statistics, enable, disable,
reset and percentile limits. Import must have no side effects.

### Construction boundary

The record types and checks on paired endpoints in `src/perf_hooks/records.ts`
are shared between providers. `src/perf_hooks/host.js` borrows
`MeasureOptions` for one call. It selects the named or numeric
endpoints and builds a fresh options object for Node. It retains
no reference to the caller’s object.

The handle inputs of factory-created classes belong to the private module
`src/perf_hooks/entries.ts`. Only this package can name them. The constructor
transfers ownership without exposing a platform object.

With no detail set, a mark with options has exactly the same name, type,
null detail and zero duration as a mark without options.

Registration uses only the entryTypes form with a string list. It cannot
switch observer modes or supply an invalid options shape and does not
throw. Unsupported entry names select no events.

### Files of perf_hooks

- `contract/cases/perf_hooks/history.out`, `contract/cases/perf_hooks/history.ts`
- `contract/cases/perf_hooks/loop.out`, `contract/cases/perf_hooks/loop.ts`
- `contract/cases/perf_hooks/marks.out`, `contract/cases/perf_hooks/marks.ts`
- `contract/cases/perf_hooks/measures.out`, `contract/cases/perf_hooks/measures.ts`
- `contract/cases/perf_hooks/observer.out`, `contract/cases/perf_hooks/observer.ts`
- `contract/cases/perf_hooks/records.out`, `contract/cases/perf_hooks/records.ts`
- `contract/cases/perf_hooks/sampling.out`, `contract/cases/perf_hooks/sampling.ts`
- `src/perf_hooks/host.js`, `src/perf_hooks/host.d.ts`, `src/perf_hooks.ts`
- `src/perf_hooks/entries-host.js`, `src/perf_hooks/entries-host.d.ts`, `src/perf_hooks/entries.ts`
- `src/perf_hooks/records.ts`
