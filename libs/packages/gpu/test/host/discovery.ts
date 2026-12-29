import { Gpu, line, plane, space } from "gpu:core";

export async function main(): Task<void> {
    const one = line(4, 64);
    const two = plane(2, 4, 1, 8);
    const three = space(2, 4, 1, 8, 9, 10);
    if (one.groups.x !== 4 || one.threads.y !== 1 || two.threads.y !== 8 || three.threads.z !== 10) {
        throw new Error("Grid components");
    }
    const first = await Gpu.first();
    const all = await Gpu.all();
    if ((first === null) !== (all.len() === 0)) {
        throw new Error("Device discovery disagrees");
    }
    if (first !== null && first.limits.threadsPerGroup === 0) {
        throw new Error("Invalid thread limit");
    }
}
