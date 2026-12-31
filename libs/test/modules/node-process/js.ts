import { MemoryUsage, memoryUsage } from "node:process";

function observe<T>(value: T): void {}

function checkMemoryUsageFields(subject: MemoryUsage): void {
    observe(subject.rss);
    observe(subject.heapTotal);
    observe(subject.heapUsed);
    observe(subject.external);
    observe(subject.arrayBuffers);
}

function checkMemoryUsageConstruction(
    rss: int64,
    heapTotal: int64,
    heapUsed: int64,
    external: int64,
    arrayBuffers: int64,
): void {
    new MemoryUsage(rss, heapTotal, heapUsed, external, arrayBuffers);
}

export function checkMemoryUsage(): void {
    const report = memoryUsage();
    checkMemoryUsageFields(report);
    if (report.rss <= 0) {
        throw new Error("memoryUsage().rss");
    }
}
