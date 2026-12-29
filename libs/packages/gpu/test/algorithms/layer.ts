import { Gpu } from "gpu:core";
import { Grid2, map, multiply, zip } from "gpu:algorithms";
import { exp, max } from "gpu:math";

function relu(x: float32): float32 {
    return max(x, 0);
}

function silu(x: float32): float32 {
    return x / (1 + exp(-x));
}

function clip(gpu: Gpu, tokens: Grid2<float32>): Grid2<float32> {
    const clipped = gpu.empty<float32>(tokens.values.count);
    map(gpu, tokens.values, clipped, x => relu(x));
    return new Grid2<float32>(clipped, tokens.width, tokens.height);
}

type FeedForward = {
    gate: Grid2<float32>,
    up: Grid2<float32>,
    down: Grid2<float32>
};

export function forward(
    gpu: Gpu,
    layer: FeedForward,
    tokens: Grid2<float32>
): Grid2<float32> {
    const gate = multiply(gpu, tokens, layer.gate);
    const up = multiply(gpu, tokens, layer.up);
    const mixed = gpu.empty<float32>(up.values.count);
    zip(gpu, gate.values, up.values, mixed, (g, u) => silu(g) * u);
    const hidden = new Grid2<float32>(mixed, up.width, up.height);
    return multiply(gpu, hidden, layer.down);
}

function check(got: float32, expected: float32): void {
    const delta = got - expected;
    if (!(delta >= -0.00001 && delta <= 0.00001)) {throw new Error(`Expected ${expected}, got ${got}`);}
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {throw new Error("No device");}
    const input = gpu.buffer<float32>([1, 2, -1, 0.5]);
    const tokens = new Grid2<float32>(input, 2, 2);
    const layer: FeedForward = {
        gate: new Grid2<float32>(
            gpu.buffer<float32>([1, 0, -1, 0, 1, 1]), 3, 2
        ),
        up: new Grid2<float32>(
            gpu.buffer<float32>([1, 1, 0, 0, 1, 2]), 3, 2
        ),
        down: new Grid2<float32>(
            gpu.buffer<float32>([1, 0, 0, 1, 1, 1]), 2, 3
        )
    };
    const positive = await clip(gpu, tokens).values.read();
    const result = await forward(gpu, layer, tokens).values.read();
    if (positive.len() !== 4 || result.len() !== 4) {throw new Error("Output shape");}
    check(positive[0], 1);
    check(positive[1], 2);
    check(positive[2], 0);
    check(positive[3], 0.5);
    check(result[0], 3.655293);
    check(result[1], 8.209017);
    check(result[2], 1.495303);
    check(result[3], 1.0707468);
}
