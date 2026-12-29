import { bfloat16 } from "lang:numbers";
import { Gpu } from "gpu:core";
import { Vector } from "@tsonic/simd";

function host(): void {
    let input: float32[4] = [1, 2, 3, 4];
    const a = new Vector<float32, 4>(input);
    input[0] = 100;
    const b = new Vector<float32, 4>(2);
    if (a.count() !== 4 || a.get(0) !== 1 || a.dot(b) !== 20 || (a * b).sum() !== 20) {
        throw new Error("vector");
    }
    if (a.sum() !== 10 || a.min() !== 1 || a.max() !== 4) {
        throw new Error("reduction");
    }
    if ((a + b).get(3) !== 6 || (a - b).get(0) !== -1 || (a / b).get(2) !== 1.5) {
        throw new Error("operators");
    }
    const choose = a.less(b);
    if (!choose.get(0) || choose.get(1) || a.choose(choose, b).sum() !== 7) {
        throw new Error("mask");
    }
    const three = new Vector<int32, 3>([2147483647, 2, 3]);
    if ((three * three).sum() !== 14) {
        throw new Error("integer wrap and tail");
    }
    const integer = a.cast<int64>();
    if (integer.sum() !== 10 || integer.cast<float16>().get(2) !== 3) {
        throw new Error("cast");
    }
    const tiny = new Vector<bfloat16, 2>([1, 2]);
    if ((tiny + tiny).sum() !== 6 || (tiny * tiny).sum() !== 5) {
        throw new Error("bfloat16");
    }
}

export async function main(): Task<void> {
    host();
    const gpu = await Gpu.first();
    if (gpu === null) {
        return;
    }
    const a = Vector.load<float32, 4>([1, 2, 3, 4], 0);
    const b = new Vector<float32, 4>(2);
    const input = gpu.buffer<Vector<float32, 4>>([a, b]);
    const output = gpu.empty<float32>(2);
    gpu.each(2, at => {
        const entry = at.read(input)[at.index];
        at.set(output, (entry * b).sum());
    });
    const values = await output.read();
    if (values[0] !== 20 || values[1] !== 16) {
        throw new Error("device vector");
    }
}
