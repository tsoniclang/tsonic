import { Gpu } from "gpu:core";
import { setTimeout } from "node:timers/promises";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const values = gpu.empty<uint32>(65536);
    gpu.each(values.count, at => at.set(values, at.index));
    const pending = values.read();
    await setTimeout(1);
    const result = await move(pending);
    await gpu.done();
    if (result[65535] !== 65535) {
        throw new Error("Read did not survive the timer");
    }
}
