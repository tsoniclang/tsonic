import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const word = gpu.empty<uint32>(1);
    gpu.each(1, at => at.set(word, 7));
    const earlier = word.read();
    gpu.each(1, at => at.set(word, 9));
    const later = await word.read();
    const first = await move(earlier);
    if (later[0] !== 9 || first[0] !== 7) {
        throw new Error("Overlapping reads");
    }
    const zeros = gpu.empty<int32>(3);
    let list = await zeros.read();
    if (list.len() !== 3 || list[0] !== 0 || list[2] !== 0) {
        throw new Error("Initial contents");
    }
    let input: int32[] = [1, 2, 3, 4];
    zeros.write(input.slice(1));
    input[1] = 8;
    list = await zeros.readInto(move(list));
    if (list[0] !== 2 || list[1] !== 3 || list[2] !== 4) {
        throw new Error("Snapshot");
    }
    const bytes = gpu.empty<uint8>(1025);
    bytes.fill(9);
    for (const x of await bytes.read()) {
        if (x !== 9) {
            throw new Error("Byte fill");
        }
    }
    zeros.fill(-9);
    for (const x of await zeros.read()) {
        if (x !== -9) {
            throw new Error("Fill");
        }
    }
    zeros.part(1, 2).fill(17);
    list = await zeros.readInto(move(list));
    if (list[0] !== -9 || list[1] !== 17 || list[2] !== 17) {
        throw new Error("Part fill");
    }
    const fixed: int32[3] = [9, 7, 5];
    zeros.write(fixed);
    list = await zeros.readInto(move(list));
    if (list[2] !== 5) {
        throw new Error("Fixed array");
    }
    let short: int32[] = [0];
    try {
        short = await zeros.readInto(move(short));
    } catch (error) {
        return;
    }
    throw new Error("Short list accepted");
}
