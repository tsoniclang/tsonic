import { EventLoopUtilization, IntervalHistogram, eventLoopUtilization, monitorEventLoopDelay } from "node:perf_hooks";

export function main(): void {
    const first = eventLoopUtilization();
    const delta = eventLoopUtilization(first);
    if (delta.active < 0.0 || delta.idle < 0.0 || delta.utilization < 0.0 || delta.utilization > 1.0) {
        throw new Error("utilization");
    }
    const sample = monitorEventLoopDelay();
    if (!sample.enable()) {
        throw new Error("enable");
    }
    sample.reset();
    if (!sample.disable()) {
        throw new Error("disable");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkEventLoopUtilizationFields(subject: EventLoopUtilization): void {
    observe(subject.utilization);
    observe(subject.active);
    observe(subject.idle);
}

function checkEventLoopUtilizationConstruction(utilization: float64, active: float64, idle: float64): void {
    new EventLoopUtilization(utilization, active, idle);
}

function checkIntervalHistogramEnable(subject: IntervalHistogram): void {
    subject.enable();
}
function checkIntervalHistogramDisable(subject: IntervalHistogram): void {
    subject.disable();
}
function checkIntervalHistogramReset(subject: IntervalHistogram): void {
    subject.reset();
}
function checkIntervalHistogramMin(subject: IntervalHistogram): void {
    subject.min();
}
function checkIntervalHistogramMax(subject: IntervalHistogram): void {
    subject.max();
}
function checkIntervalHistogramMean(subject: IntervalHistogram): void {
    subject.mean();
}
function checkIntervalHistogramStddev(subject: IntervalHistogram): void {
    subject.stddev();
}

function checkIntervalHistogramPercentile(subject: IntervalHistogram, percentile: float64): void {
    subject.percentile(percentile);
}

function checkEventLoopUtilization(): void {
    eventLoopUtilization();
}
function checkMonitorEventLoopDelay(): void {
    monitorEventLoopDelay();
}
