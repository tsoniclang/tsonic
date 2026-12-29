import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("This computer has no usable GPU");
    }
    const values = gpu.buffer<float32>([1, 2, 3, 4]);
    const factor: float32 = 3;
    gpu.each(values.count, at => {
        const cells = at.cells(values);
        cells.store(at.index, cells.load(at.index) * factor);
    });
    const result = await values.read();
    if (result.len() !== 4 || result[0] !== 3 || result[1] !== 6 || result[2] !== 9 || result[3] !== 12) {
        throw new Error("GPU scale");
    }
}
