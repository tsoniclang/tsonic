import { Worker, WorkerOptions, ResourceLimits, isMainThread } from "node:worker_threads";
import { stdout, argv } from "node:process";

export function main(): void {
    if (!isMainThread()) {
        return;
    }
    let limits = new ResourceLimits();
    limits.maxOldGenerationSizeMb = 128;
    limits.maxYoungGenerationSizeMb = 32;
    limits.codeRangeSizeMb = 32;
    limits.stackSizeMb = 4;
    let options = new WorkerOptions();
    options.resourceLimits = move(limits);
    const worker = new Worker(argv()[1], options);
    const actual = worker.resourceLimits();
    if (
        (actual.maxOldGenerationSizeMb ?? 0) !== 128 ||
        (actual.maxYoungGenerationSizeMb ?? 0) !== 32 ||
        (actual.codeRangeSizeMb ?? 0) !== 32 ||
        (actual.stackSizeMb ?? 0) !== 4
    ) {
        throw new Error("limits");
    }
    stdout().write("worker limits\n");
}
