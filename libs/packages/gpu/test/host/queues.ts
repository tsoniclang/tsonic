import { Gpu, type Queue } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const second: Queue = gpu.queue();
    const next = gpu.empty<int32>(4);
    second.after(gpu.mark());
    const begin = second.mark();
    second.write(next, [2, 4, 6, 8]);
    const ready = second.mark();
    gpu.after(ready);
    gpu.each(next.count, at => {
        const cells = at.cells(next);
        cells.store(at.index, cells.load(at.index) + 1);
    });
    await ready.reached();
    const result = await next.read();
    if (result[0] !== 3 || result[3] !== 9) {
        throw new Error("Order");
    }
    if (gpu.has("timing")) {
        const nanoseconds = await begin.until(ready);
        if (nanoseconds === 0) {
            throw new Error("Elapsed time");
        }
    }
}
