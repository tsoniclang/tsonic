import { eventLoopUtilization, monitorEventLoopDelay } from "node:perf_hooks";

export function main(): void {
    const first = eventLoopUtilization();
    const delta = eventLoopUtilization(first);
    if (delta.active < 0.0 || delta.idle < 0.0 || delta.utilization < 0.0 || delta.utilization > 1.0) throw new Error("utilization");
    const sample = monitorEventLoopDelay();
    if (!sample.enable()) throw new Error("enable");
    sample.reset();
    if (!sample.disable()) throw new Error("disable");
}
