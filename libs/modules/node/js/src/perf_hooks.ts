import {
    Utilization,
    performance as nodePerformance,
    monitorEventLoopDelay as nodeMonitorEventLoopDelay,
} from "perf_hooks";
import type { IntervalHistogram as NodeHistogram } from "perf_hooks";
import { monitorEventLoopDelayHandle } from "./perf_hooks/host.js";
import { EventLoopUtilization } from "./perf_hooks/records";
export { EventLoopUtilization } from "./perf_hooks/records";

type HistogramHandle = { value: NodeHistogram };

export function eventLoopUtilization(): EventLoopUtilization {
    const result = nodePerformance().eventLoopUtilization();
    return new EventLoopUtilization(result.utilization(), result.active(), result.idle());
}

export function eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization {
    const fields = new Utilization(previous.utilization, previous.active, previous.idle);
    const result = nodePerformance().eventLoopUtilization(fields);
    return new EventLoopUtilization(result.utilization(), result.active(), result.idle());
}

export class IntervalHistogram {
    private readonly handle: NodeHistogram;

    constructor(handle: owned<HistogramHandle>) {
        this.handle = handle.value;
    }

    enable(): boolean {
        return this.handle.enable();
    }
    disable(): boolean {
        return this.handle.disable();
    }
    reset(): void {
        this.handle.reset();
    }
    min(): float64 {
        return this.handle.min();
    }
    max(): float64 {
        return this.handle.max();
    }
    mean(): float64 {
        return this.handle.mean();
    }
    stddev(): float64 {
        return this.handle.stddev();
    }

    percentile(percentile: float64): float64 {
        if (!(percentile > 0.0 && percentile <= 100.0)) {
            throw new Error("ERR_OUT_OF_RANGE: The percentile must be greater than zero and at most 100");
        }
        return this.handle.percentile(percentile);
    }
}

export function monitorEventLoopDelay(): IntervalHistogram {
    const handle: HistogramHandle = { value: nodeMonitorEventLoopDelay() };
    return new IntervalHistogram(move(handle));
}

export function monitorEventLoopDelay(resolution: uint32): IntervalHistogram {
    const handle: HistogramHandle = { value: monitorEventLoopDelayHandle(float64(resolution)) };
    return new IntervalHistogram(move(handle));
}
