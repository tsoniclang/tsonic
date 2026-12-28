import { startsWith } from "common:text";
import { eventLoopUtilization } from "node:perf_hooks";
import { IntervalHistogram, EventLoopUtilization, monitorEventLoopDelay } from "node:perf_hooks";
import { performance } from "js:performance";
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
    if (max !== 0.0 || min <= max || mean === mean || stddev === stddev) return false;
    return finite(loop.percentile(50.0)) && finite(loop.percentile(99.0)) && finite(loop.percentile(100.0));
}

export function main(): void {
    const before = performance.now();
    const after = performance.now();
    const origin = performance.timeOrigin();
    if (!finite(before) || !finite(after) || after < before || !(origin > 0.0 && finite(origin))) {
        throw new Error("clock values");
    }
    stdout().write("clock\n");

    const first = eventLoopUtilization();
    const interval = eventLoopUtilization(first);
    const methodInterval = eventLoopUtilization(first);
    const current = eventLoopUtilization();
    if (!validUtilization(first) || !validUtilization(interval) || !validUtilization(methodInterval) || !validUtilization(current)) {
        throw new Error("utilization values");
    }
    if (current.active < first.active || current.idle < first.idle) {
        throw new Error("utilization monotonic");
    }
    stdout().write("utilization\n");

    try {
        monitorEventLoopDelay(0);
        throw new Error("zero resolution accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error);
    }
    const loop = monitorEventLoopDelay();
    if (!loop.enable() || loop.enable() || !validDelay(loop)) throw new Error("delay initial");
    const resolved = monitorEventLoopDelay(16);
    if (!resolved.enable() || !validDelay(resolved)) throw new Error("delay resolution");
    stdout().write("delay\n");

    if (!loop.disable() || loop.disable() || !validDelay(loop)) throw new Error("delay disable");
    loop.reset();
    if (!validDelay(loop)) throw new Error("delay reset");
    if (!loop.enable() || loop.enable() || !validDelay(loop)) throw new Error("delay enable");
    stdout().write("state\n");

    try { loop.percentile(0.0); }
    catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error);
        stdout().write("low percentile\n");
    }
    try { loop.percentile(101.0); }
    catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error);
        stdout().write("high percentile\n");
    }
    resolved.disable();
    loop.disable();
}
