import { contains } from "common:text";
import { Gpu } from "gpu:core";

function measure(values: Slice<int32>, which: uint32, point: uint32): uint32 {
    if (which === 0) {
        return values.slice(point).len();
    }
    if (which === 1) {
        return values.slice(1, point).len();
    }
    if (which === 2) {
        return values.slice(point, 2).len();
    }
    const [low, high] = values.split(point);
    return low.len() * 10 + high.len();
}

function cpu(which: uint32, bad: uint32, expected: uint32): void {
    const values: int32[4] = [1, 2, 3, 4];
    if (measure(values, which, 1) !== expected) {
        throw new Error("wrong host lengths");
    }
    try {
        measure(values, which, bad);
    } catch (error) {
        if (which === 2 && error.message.contains("end is before the start")) {
            return;
        }
        if (which !== 2 && error.message.contains("index is out of range")) {
            return;
        }
        throw new Error("wrong host bounds error");
    }
    throw new Error("missing host bounds error");
}

export async function main(): Task<void> {
    const bad: uint32[] = [5, 5, 3, 4294967295];
    const expected: uint32[] = [3, 0, 1, 13];
    for (let i: uint32 = 0; i < bad.len(); i += 1) {
        cpu(i, bad[i], expected[i]);
    }
    const gpu = await Gpu.first();
    if (gpu === null) {
        return;
    }
    const input = gpu.buffer<int32>([1, 2, 3, 4]);
    const output = gpu.empty<uint32>(2);
    for (let i: uint32 = 0; i < bad.len(); i += 1) {
        const which = i;
        const invalid = bad[i];
        gpu.each(2, at => {
            const point: uint32 = at.index === 0 ? invalid : 1;
            const size = measure(at.read(input), which, point);
            at.set(output, size + which + 1);
        });
        let failed = false;
        try {
            await gpu.done();
        } catch (error) {
            failed = error.message.contains("GPU index out of range") && error.message.contains("main.ts:");
        }
        if (!failed) {
            throw new Error("missing device bounds error or location");
        }
        const result = await output.read();
        if (result[0] !== i + 1 || result[1] !== expected[i] + i + 1) {
            throw new Error("wrong lengths after bounds error");
        }
    }
    gpu.each(2, at => at.set(output, measure(at.read(input), 3, 4)));
    if ((await output.read())[0] !== 40) {
        throw new Error("cannot split at the end after a bad split");
    }
}
