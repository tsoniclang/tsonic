## node:perf_hooks

See [loop sampling signatures](../scope/host.md#nodeperf_hooks). For marks, measurements and observers use `js:performance`.

`eventLoopUtilization()` captures active time, idle time and the active share of the total. With a previous sample the result covers the interval since that sample. For example, save `const start = eventLoopUtilization()` before a wait, then read `eventLoopUtilization(start)`. Zero total time gives zero utilization.

`monitorEventLoopDelay()` returns an inactive histogram. The resolution overload sets the sampling interval in milliseconds. The host validates the resolution. Enable sampling, then read minimum, maximum, mean, standard deviation and percentiles in nanoseconds. Percentiles must be greater than zero and at most 100. Reset clears accumulated observations. Disable stops sampling. The native provider releases its sampling handle when the owner is dropped.

Check repeated enable and disable, reset, empty and populated histograms, invalid percentiles and utilization deltas. Combined clients also check the shared timeline through its public module.

### Files of perf_hooks

- `contract/cases/perf_hooks/history.out`, `contract/cases/perf_hooks/history.ts`
- `contract/cases/perf_hooks/loop.out`, `contract/cases/perf_hooks/loop.ts`
- `contract/cases/perf_hooks/marks.out`, `contract/cases/perf_hooks/marks.ts`
- `contract/cases/perf_hooks/measures.out`, `contract/cases/perf_hooks/measures.ts`
- `contract/cases/perf_hooks/observer.out`, `contract/cases/perf_hooks/observer.ts`
- `contract/cases/perf_hooks/records.out`, `contract/cases/perf_hooks/records.ts`
- `contract/cases/perf_hooks/sampling.out`, `contract/cases/perf_hooks/sampling.ts`
- `src/perf_hooks/host.js`, `src/perf_hooks/host.d.ts`, `src/perf_hooks.ts`
- `src/perf_hooks/records.ts`
