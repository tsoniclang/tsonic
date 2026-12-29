import { Gpu, line, plane, space, type Grid } from "gpu:core";

function invalid(gpu: Gpu, shape: Grid): void {
    try {
        gpu.run(shape, at => at.barrier());
    } catch (error) {
        return;
    }
    throw new Error("Invalid launch accepted");
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    invalid(gpu, line(0, 1));
    invalid(gpu, plane(1, 1, 2, 0));
    invalid(gpu, space(1, 1, 1, 1, 1, gpu.limits.threads.z + 1));
    invalid(gpu, line(1, gpu.limits.threadsPerGroup + 1));
    invalid(gpu, line(4294967295, 2));
    const marks = gpu.empty<uint32>(72);
    gpu.run(space(2, 3, 2, 3, 1, 2), at => {
        if (at.group.x * 3 + at.thread.x !== at.global.x) {
            at.fail("group index");
        }
        at.set(marks, at.index + 1);
    });
    const result = await marks.read();
    for (let i: uint32 = 0; i < 72; i++) {
        if (result[i] !== i + 1) {
            throw new Error("Grid index");
        }
    }
}
