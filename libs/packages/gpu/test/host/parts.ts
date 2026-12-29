import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const a = gpu.buffer<int32>([0, 1, 2, 3, 4, 5, 6, 7]);
    const left = a.part(0, 6);
    const right = a.part(2, 6);
    left.copyTo(right);
    const moved = await a.read();
    for (let i: uint32 = 0; i < 6; i += 1) {
        if (moved[i + 2] !== int32(i)) {
            throw new Error("Overlapping right");
        }
    }
    right.copyTo(left);
    left.copyTo(left);
    const again = await a.read();
    for (let i: uint32 = 0; i < 6; i += 1) {
        if (again[i] !== int32(i)) {
            throw new Error("Overlapping left");
        }
    }
    const end = a.part(8, 0);
    if ((await end.read()).len() !== 0) {
        throw new Error("Empty end");
    }
    let errors: int32 = 0;
    try {
        a.part(8, 1);
    } catch (error) {
        errors += 1;
    }
    try {
        a.part(1, 4294967295);
    } catch (error) {
        errors += 1;
    }
    try {
        left.copyTo(a);
    } catch (error) {
        errors += 1;
    }
    try {
        a.write([1, 2]);
    } catch (error) {
        errors += 1;
    }
    if (errors !== 4) {
        throw new Error("Bounds");
    }
}
