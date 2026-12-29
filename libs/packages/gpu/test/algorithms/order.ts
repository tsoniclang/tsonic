import { Gpu } from "gpu:core";
import { sort, filter } from "gpu:algorithms";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const source = gpu.buffer<uint32>([31, 11, 21, 12, 32, 22, 13]);
    const ordered = sort(gpu, source, (a, b) => a / 10 < b / 10);
    const sorted = await ordered.read();
    const expected: uint32[7] = [11, 12, 13, 21, 22, 31, 32];
    for (let i: uint32 = 0; i < 7; i += 1) {
        if (sorted[i] !== expected[i]) {
            throw new Error("Stable merge");
        }
    }
    const chosen = await filter(gpu, source, x => x % 10 === 2);
    const selected = await chosen.read();
    if (selected.len() !== 3 || selected[0] !== 12 || selected[1] !== 32 || selected[2] !== 22) {
        throw new Error("Stable filter");
    }
    const none = await filter(gpu, source, x => x === 0);
    const empty = sort(gpu, none, (a, b) => a < b);
    if (none.len() !== 0 || empty.count !== 0) {
        throw new Error("Empty selection");
    }
    const original = await source.read();
    if (original[0] !== 31 || original[6] !== 13) {
        throw new Error("Input changed");
    }
}
