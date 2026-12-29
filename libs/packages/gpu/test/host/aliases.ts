import { type At, type Buffer, Gpu, line } from "gpu:core";

function choose(at: At, left: Buffer<uint32>, right: Buffer<uint32>): uint32 {
    return at.read(at.index === 0 ? left : right)[at.index];
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const all = gpu.buffer<uint32>([1, 2, 3, 4, 0, 0, 0, 0]);
    const input = all.part(0, 4);
    const output = all.part(4, 4);
    const overlap = all.part(3, 4);
    let refused = false;
    try {
        gpu.each(4, at => at.set(overlap, at.read(input)[at.index]));
    } catch (error) {
        refused = true;
    }
    if (!refused) {
        throw new Error("Overlapping views");
    }
    gpu.each(4, at => {
        if (at.has("tiles")) {
            at.set(overlap, 1);
        } else {
            at.set(output, at.read(input)[at.index]);
        }
    });
    if ((await output.read())[3] !== 4) {
        throw new Error("Inactive view conflicted");
    }
    const right = gpu.buffer<uint32>([9, 8, 7, 6]);
    gpu.each(4, at => at.set(output, at.read(at.index === 0 ? input : right)[at.index]));
    const direct = await output.read();
    if (direct[0] !== 1 || direct[3] !== 6) {
        throw new Error("Selected input");
    }
    gpu.each(4, at => at.set(output, choose(at, right, input)));
    const indirect = await output.read();
    if (indirect[0] !== 9 || indirect[3] !== 4) {
        throw new Error("Selected helper input");
    }
    const unused = gpu.room<uint32>(gpu.limits.sharedBytes);
    gpu.each(4, at => {
        if (at.has("tiles")) {
            at.shared(unused).store(at.index, 0);
        } else {
            at.set(output, at.read(input)[at.index]);
        }
    });
    if ((await output.read())[1] !== 2) {
        throw new Error("Inactive room reserved storage");
    }
    const room = gpu.room<uint32>(4);
    gpu.run(line(1, 4), at => {
        const local = at.shared<uint32, 4>();
        const more = at.shared(room);
        local.store(at.index, at.read(input)[at.index]);
        more.store(at.index, 10);
        at.barrier();
        at.set(output, local.load(3 - at.index) + more.load(at.index));
    });
    const result = await output.read();
    if (result[0] !== 14 || result[3] !== 11) {
        throw new Error("Independent ranges");
    }
}
