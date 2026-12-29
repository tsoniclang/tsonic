import { contains } from "common:text";
import { Gpu, line } from "gpu:core";

async function faultBeforeBarrier(gpu: Gpu): Task<void> {
    const values = gpu.empty<uint32>(32);
    gpu.each(32, at => at.set(values, 123));
    gpu.run(line(1, 32), at => {
        const quotient = uint32(96) / at.index;
        at.barrier();
        at.set(values, quotient);
    });
    let reported = false;
    try {
        await gpu.done();
    } catch (error) {
        reported = error.message.contains("division") && error.message.contains("main.ts:7:");
    }
    if (!reported) {
        throw new Error("Missing division site before barrier");
    }
    const result = await values.read();
    if (result[0] !== 0) {
        throw new Error("Faulting lane did not write zero");
    }
    for (let i: uint32 = 1; i < 32; i += 1) {
        if (result[i] !== uint32(96) / i) {
            throw new Error("Lost lane after barrier");
        }
    }
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    await faultBeforeBarrier(gpu);
    const output = gpu.empty<uint32>(1);
    gpu.each(1, at => {
        at.fail("first note");
        at.cells(output).store(8, 99);
    });
    const earlier = gpu.mark();
    gpu.each(1, at => at.cells(output).store(1, 46));
    let count: int32 = 0;
    try {
        await earlier.reached();
    } catch (error) {
        if (error.message.contains("first note") && error.message.contains("main.ts:")) {
            count += 1;
        }
    }
    try {
        await gpu.done();
    } catch (error) {
        if (error.message.contains("index")) {
            count += 1;
        }
    }
    await earlier.reached();
    gpu.each(1, at => at.set(output, uint32(7) / at.index));
    try {
        await output.read();
    } catch (error) {
        if (error.message.contains("division")) {
            count += 1;
        }
    }
    if (count !== 3) {
        throw new Error("Wrong error sequence");
    }
    gpu.each(1, at => at.set(output, 9));
    if ((await output.read())[0] !== 9) {
        throw new Error("Device did not recover");
    }
}
