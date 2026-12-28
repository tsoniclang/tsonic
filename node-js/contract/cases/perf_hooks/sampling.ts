import { eventLoopUtilization } from "node:perf_hooks";
import { EventLoopUtilization, IntervalHistogram, monitorEventLoopDelay } from "node:perf_hooks";
import { setTimeout } from "node:timers/promises";
import { stdout } from "node:process";

function finite(value: float64): boolean {
    return value >= 0.0 && value <= 1.7976931348623157e308;
}

function validUtilization(value: EventLoopUtilization): boolean {
    return finite(value.active) && finite(value.idle) && value.utilization >= 0.0 && value.utilization <= 1.0;
}

function validDelay(loop: IntervalHistogram): boolean {
    const min = loop.min();
    const max = loop.max();
    const mean = loop.mean();
    const stddev = loop.stddev();
    if (!finite(min) || !finite(max) || !finite(mean) || !finite(stddev)) return false;
    if (max <= 0.0 || min > mean || mean > max) return false;
    const p50 = loop.percentile(50.0);
    const p99 = loop.percentile(99.0);
    const p100 = loop.percentile(100.0);
    if (!finite(p50) || !finite(p99) || !finite(p100)) return false;
    return p50 >= min && p50 <= max && p99 >= p50 && p99 <= max && p100 >= p99 && p100 <= max;
}

export async function main(): Task<void> {
    const loop = monitorEventLoopDelay();
    if (!loop.enable() || loop.enable()) throw new Error("delay enable");
    let attempts = 0;
    while (loop.max() <= 0.0 && attempts < 200) {
        await setTimeout(8);
        attempts += 1;
    }
    if (loop.max() <= 0.0 || !validDelay(loop)) throw new Error("delay sample");
    const start = eventLoopUtilization();
    if (!validUtilization(start)) throw new Error("util start");
    let idleObserved = false;
    attempts = 0;
    while (!idleObserved && attempts < 200) {
        await setTimeout(8);
        const delta = eventLoopUtilization(start);
        if (!validUtilization(delta)) throw new Error("util interval");
        if (delta.idle > 0.0) idleObserved = true;
        attempts += 1;
    }
    if (!idleObserved) throw new Error("util idle");
    if (!loop.disable() || loop.disable()) throw new Error("delay disable");
    loop.reset();
    if (loop.max() !== 0.0) throw new Error("delay reset");
    if (!loop.enable() || loop.enable()) throw new Error("delay reenable");
    loop.disable();
    stdout().write("sampled\n");
}
