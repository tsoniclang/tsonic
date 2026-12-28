import type { PerformanceEntry as NodePerformanceEntry } from "../../node-types/perf_hooks.js";

export declare function readNodeEntryDetail(entry: NodePerformanceEntry): string | null;
