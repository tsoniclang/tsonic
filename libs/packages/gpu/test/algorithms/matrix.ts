import { Gpu } from "gpu:core";
import { Grid2, Grid3, transpose, multiply } from "gpu:algorithms";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const a = new Grid2<int32>(gpu.buffer<int32>([1, 2, 3, 4, 5, 6]), 3, 2);
    const b = new Grid2<int32>(gpu.buffer<int32>([1, 2, 3, 4, 5, 6]), 2, 3);
    const t = transpose(gpu, a);
    const column = await t.values.read();
    if (t.width !== 2 || t.height !== 3 || column[t.index(1, 0)] !== 4 || column[5] !== 6) {
        throw new Error("Transpose");
    }
    const result = multiply(gpu, a, b);
    const data = await result.values.read();
    if (
        result.width !== 2 ||
        result.height !== 2 ||
        data[0] !== 22 ||
        data[1] !== 28 ||
        data[2] !== 49 ||
        data[3] !== 64
    ) {
        throw new Error("Product");
    }
    const wide = gpu.empty<int32>(90);
    wide.fill(2);
    const tall = new Grid2<int32>(wide, 9, 10);
    const cells = await multiply(gpu, tall, transpose(gpu, tall)).values.read();
    if (cells.len() !== 100 || cells[0] !== 36 || cells[99] !== 36) {
        throw new Error("Partial tiles");
    }
    const volume = new Grid3<int32>(wide, 5, 6, 3);
    if (volume.index(4, 5, 2) !== 89) {
        throw new Error("Volume index");
    }
    let errors: uint32 = 0;
    try {
        volume.index(5, 0, 0);
    } catch (error) {
        errors += 1;
    }
    try {
        multiply(gpu, a, a);
    } catch (error) {
        errors += 1;
    }
    try {
        new Grid2<int32>(wide, 10, 10);
    } catch (error) {
        errors += 1;
    }
    try {
        new Grid3<int32>(wide, 65536, 65536, 1);
    } catch (error) {
        errors += 1;
    }
    if (errors !== 4) {
        throw new Error("Invalid dimensions");
    }
}
