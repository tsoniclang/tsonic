import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const line = gpu.empty<uint32>(257);
    gpu.each(257, at => {
        const threads = at.grid.threads.x;
        const count = at.sum<uint32>(1);
        at.barrier();
        if (at.grid.groups.x * threads !== 257 || count !== threads) {
            at.fail("Incomplete line group");
        }
        at.set(line, count);
    });
    const plane = gpu.empty<uint32>(257 * 7);
    gpu.eachPlane(257, 7, at => {
        const threads = at.grid.threads;
        at.barrier();
        const count = at.sum<uint32>(1);
        if (at.grid.groups.x * threads.x !== 257 || at.grid.groups.y * threads.y !== 7) {
            at.fail("Plane extent");
        }
        if (count !== threads.x * threads.y) {
            at.fail("Incomplete plane group");
        }
        at.set(plane, count);
    });
    const points = await line.read();
    for (const value of points) {
        if (value === 0) {
            throw new Error("Missing line element");
        }
    }
    const pixels = await plane.read();
    for (const value of pixels) {
        if (value === 0) {
            throw new Error("Missing plane element");
        }
    }
}
