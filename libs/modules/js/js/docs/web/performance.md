## js:performance

See [public declarations](../scope.md#performancets).

Use the static `performance` methods. `now()` reads elapsed milliseconds. `timeOrigin()` is the clock origin. Marks use the current time or a supplied nonnegative start. `PerformanceMarkOptions.detail` and `PerformanceMeasureOptions.detail` supply optional text. The recorded entry retains the text in snapshots and observer delivery.

`performance.measure("span", "start", "end")` uses the last matching marks. Options can choose a numeric time or a named mark for each endpoint. Reject two sources for the same endpoint. A duration with one endpoint determines the other. Reject all three together. With neither endpoint use zero and the current time, ignoring duration. With one endpoint, a negative duration is rejected with `ERR_INVALID_ARG_VALUE`. Read entries in time order and retain insertion order for ties. Filter by name or type. Clearing by name leaves other entries intact.

`PerformanceObserver.supportedEntryTypes()` lists available types. Observe a list of types or one type with optional buffered history. Reject conflicting or missing selections. Each callback receives a snapshot. `takeRecords()` drains pending records. Disconnect stops observation. Release ends the retained callback even if the client exits early.

Check negative times, missing marks, detail, snapshot independence, clearing, filter combinations, buffered delivery, disconnection and observer lifetime.

### Files of performance

- `../test/cases/performance/release.out`, `../test/cases/performance/release.ts`
- `../test/cases/performance/validation.out`, `../test/cases/performance/validation.ts`
- `../test/cases/performance/observer-list.out`, `../test/cases/performance/observer-list.ts`
- `../test/cases/performance/records.out`, `../test/cases/performance/records.ts`
- `../test/cases/performance/resume.out`, `../test/cases/performance/resume.ts`
- `../test/cases/performance/timeline.out`, `../test/cases/performance/timeline.ts`
- `src/performance/host.js`, `src/performance/host.d.ts`, `src/performance.ts`
