## js:globals

### Performance timeline

```ts
export class PerformanceEntry implements ImplicitlyCopyable {
    constructor(name: string, entryType: string, startTime: float64, duration: float64);
    readonly name: string;
    readonly entryType: string;
    readonly startTime: float64;
    readonly duration: float64;
}

export class PerformanceMarkOptions {
    constructor();
    startTime: float64 | null;
    detail: string | null;
}

export class PerformanceMeasureOptions {
    constructor();
    start: float64 | null;
    end: float64 | null;
    duration: float64 | null;
    detail: string | null;
}

export class PerformanceObserverInit {
    constructor();
    entryTypes: string[] | null;
    type: string | null;
    buffered: boolean | null;
}

export class PerformanceObserverEntryList {
    constructor(entries: owned<PerformanceEntry[]>);
    getEntries(): PerformanceEntry[];
    getEntriesByType(type: string): PerformanceEntry[];
    getEntriesByName(name: string): PerformanceEntry[];
    getEntriesByName(name: string, type: string): PerformanceEntry[];
}

export class PerformanceObserver {
    constructor(callback: owned<(list: PerformanceObserverEntryList) => void>);
    static supportedEntryTypes(): string[];
    observe(this: mut<PerformanceObserver>, options: PerformanceObserverInit): void;
    disconnect(this: mut<PerformanceObserver>): void;
    takeRecords(this: mut<PerformanceObserver>): PerformanceEntry[];
}

export class performance {
    private constructor();
    static now(): float64;
    static timeOrigin(): float64;
    static mark(name: string): PerformanceEntry;
    static mark(name: string, options: PerformanceMarkOptions): PerformanceEntry;
    static measure(name: string): PerformanceEntry;
    static measure(name: string, start: string, end: string): PerformanceEntry;
    static measure(name: string, options: PerformanceMeasureOptions): PerformanceEntry;
    static clearMarks(): void;
    static clearMarks(name: string): void;
    static clearMeasures(): void;
    static clearMeasures(name: string): void;
    static getEntries(): PerformanceEntry[];
    static getEntriesByType(type: string): PerformanceEntry[];
    static getEntriesByName(name: string): PerformanceEntry[];
    static getEntriesByName(name: string, type: string): PerformanceEntry[];
}
```

**Behavior.** `performance.now()` is a monotonic millisecond clock measured
from `timeOrigin`. It is not wall-clock time. `mark` records a named timestamp.
A null `startTime` uses `now()`. Queries sort entries by start time
and keep recording order for ties. A named endpoint uses the most recently
recorded mark with that name, regardless of its timestamp.

`measure` with two endpoints records the signed difference, even if the
end is earlier. With one endpoint and a duration, add or subtract the
duration to obtain the other endpoint. A computed start may be negative.
Otherwise start defaults to zero and end to now. A duration alone has no
effect, even when negative. Node validates the measurement. A negative
duration with an endpoint, all three of `start`, `end` and `duration`, or
a missing mark fails with `ERR_INVALID_ARG_VALUE`.
`clearMarks()` and
`clearMeasures()` clear all entries of that type. `PerformanceEntry` is an
owned snapshot with readonly `name`, `entryType`, `startTime` and `duration`.
An observer callback receives a batch in start-time order on the program
thread. Equal start times keep their recording order. `disconnect()` stops delivery. The observer keeps its callback
so that a later `observe` can resume delivery.
`takeRecords()` removes and returns pending entries in recording order,
even when their start times decrease. `observe`, `disconnect`
and `takeRecords` change the observer through `this:
mut<PerformanceObserver>`. `PerformanceObserver.supportedEntryTypes()` returns
a new owned string array of the target's supported entry type names.
`PerformanceObserverEntryList.getEntries()` returns a fresh
owned snapshot. Name and type selectors match exactly, with an absent type
matching all types.

**Ownership and errors.** `PerformanceEntry` values returned by every method
are owned copies of the platform entry and are not constructible from platform
handles. The public plain-data constructor copies its scalar fields.
Keep the observer alive for as long as delivery is needed. Its private
holder owns the native observer. Its release disconnects and ends the
callback exactly once through the shared subscription helper. An
explicit `disconnect()` alone permits observation to resume. Its callback
is an `owned` function that must not retain a loan of the entry list. It may
copy `PerformanceEntry` values before returning. All returned arrays are owned
`PerformanceEntry[]`. `observe` validates options synchronously and copies the
option fields during the call. Both `entryTypes` and `type` present, or neither
present, fails with `ERR_INVALID_ARG_VALUE`. An empty list is valid and
selects no entries. Switching from single to multiple types or back on
an active observer fails with `ERR_INVALID_ARG_VALUE`. No option array is
retained. The native observer reads the supplied names synchronously.
`buffered` with `type` is forwarded as the platform supports. Node ignores unsupported entry types. Invalid measurements and missing
endpoint marks fail with `ERR_INVALID_ARG_VALUE`.

**JavaScript implementation.** `performance.mjs` calls the global `performance`
object and global `PerformanceObserver`, copies entries into owned plain-data
values and drops platform-only fields. The host resolves named endpoints
in the same call that records the measure. Sorted query results cannot
recover the order in which the marks were made. It reads the platform
`PerformanceObserver.supportedEntryTypes` array and copies it into an owned
string array for the static method. `performance.rules.json` states that the
observer callback is owned, called later, repeatedly and on the program thread,
with native error handling. Mark and measure allocate owned entries and keep no
input loans. A measure with just a name uses zero and the current
timestamp, so it cannot fail validation. Explicit negative timestamps
and unknown marks fail during the native call. The platform supplies
a message with each timestamp, mark or observer-mode error. `now` is non-failing and monotonic per process. `disconnect` and
`takeRecords` do not fail for a live observer. Runtime-valued static data uses
the method because a static constant requires a constant initializer.

**Omissions.** `PerformanceEventTiming`, resource and navigation timings and
browser-only entry types are absent. `toJSON` is omitted because JSON is not
part of the language. Buffer and file output of performance data belongs to
Node diagnostics.

**Installed clients.** `contract/cases/performance` contains `validation.ts`, `observer-list.ts`, `records.ts`, `resume.ts`, `timeline.ts`.

**Required checks.** now monotonic, mark measure, measure by name, clear marks,
observer delivery, observer disconnect, take records, invalid measure, time
origin, supported entry types, repeated marks out of time order, reversed marks,
signed intervals, duration with one endpoint, duration alone.

### Files of performance

- `contract/cases/performance/release.out`, `contract/cases/performance/release.ts`
- `contract/cases/performance/validation.out`, `contract/cases/performance/validation.ts`
- `contract/cases/performance/observer-list.out`, `contract/cases/performance/observer-list.ts`
- `contract/cases/performance/records.out`, `contract/cases/performance/records.ts`
- `contract/cases/performance/resume.out`, `contract/cases/performance/resume.ts`
- `contract/cases/performance/timeline.out`, `contract/cases/performance/timeline.ts`
- `src/performance/host.js`, `src/performance/host.d.ts`, `src/performance.ts`
