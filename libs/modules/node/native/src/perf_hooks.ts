import { drop } from "lang:classes";
import { uncaught } from "common:tasks";
import { usage } from "./performance/clock";
import { NativeDelay } from "./perf_hooks/samples";
import { EventLoopUtilization } from "./perf_hooks/records";
export { EventLoopUtilization } from "./perf_hooks/records";

type HistogramHandle = { value: NativeDelay };

export function eventLoopUtilization(): EventLoopUtilization {
    return usage(0.0, 0.0);
}

export function eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization {
    return usage(previous.active, previous.idle);
}

export class IntervalHistogram {
    private readonly handle: NativeDelay;

    constructor(handle: owned<HistogramHandle>) {
        const { value } = move(handle);
        this.handle = move(value);
    }

    @drop
    private release(this: mut<IntervalHistogram>): void {
        try {
            this.handle.disable();
        } catch (error) {
            uncaught(move(error));
        }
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
    return monitorEventLoopDelay(10);
}

export function monitorEventLoopDelay(resolution: uint32): IntervalHistogram {
    if (resolution === 0) {
        throw new Error("ERR_OUT_OF_RANGE: The resolution must be greater than zero");
    }
    const handle: HistogramHandle = { value: new NativeDelay(resolution) };
    return new IntervalHistogram(move(handle));
}
