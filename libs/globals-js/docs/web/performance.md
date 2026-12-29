## js:performance

See [public declarations](../scope.md#performancets).

Use the static `performance` methods. `now()` reads elapsed milliseconds. `timeOrigin()` is the clock origin. Marks use the current time or a supplied nonnegative start. `PerformanceMarkOptions.detail` and `PerformanceMeasureOptions.detail` supply optional text. The recorded entry retains the text in snapshots and observer delivery.

`performance.measure("span", "start", "end")` uses the last matching marks. Options can choose a numeric time or a named mark for each endpoint. Reject two sources for the same endpoint. A duration with one endpoint determines the other. Reject all three together. With neither endpoint use zero and the current time. Read entries in time order and retain insertion order for ties. Filter by name or type. Clearing by name leaves other entries intact.

`PerformanceObserver.supportedEntryTypes()` lists available types. Observe a list of types or one type with optional buffered history. Reject conflicting or missing selections. Each callback receives a snapshot. `takeRecords()` drains pending records. Disconnect stops observation. Release ends the retained callback even if the client exits early.

Check negative times, missing marks, detail, snapshot independence, clearing, filter combinations, buffered delivery, disconnection and observer lifetime.

### Files of performance

- `contract/cases/performance/release.out`, `contract/cases/performance/release.ts`
- `contract/cases/performance/validation.out`, `contract/cases/performance/validation.ts`
- `contract/cases/performance/observer-list.out`, `contract/cases/performance/observer-list.ts`
- `contract/cases/performance/records.out`, `contract/cases/performance/records.ts`
- `contract/cases/performance/resume.out`, `contract/cases/performance/resume.ts`
- `contract/cases/performance/timeline.out`, `contract/cases/performance/timeline.ts`
- `src/performance/host.js`, `src/performance/host.d.ts`, `src/performance.ts`
