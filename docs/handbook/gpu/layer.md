---
title: "A layer of a language model"
description: "Apply ReLU to a buffer and combine three matrix products with SiLU in a feed-forward layer."
spec: ["GPU.md", "GENERICS.md"]
---

## Apply an activation function

ReLU replaces negative numbers with zero. SiLU multiplies a number by its sigmoid. Both are ordinary functions that you can call on the CPU. The same functions can run inside a kernel.

For a whole buffer, `map` calls `relu` once for each element and puts the answers in `clipped`. Reading and writing the same buffer in one run is refused. Give both `map` and `zip` an output buffer of their own.

## Combine two projections

Each row of the input holds the numbers for one token. Multiply the input by two weight matrices, `gate` and `up`. For each pair of corresponding elements, `zip` applies SiLU to the gate value and multiplies it by the up value. This is SwiGLU. The last matrix product brings each row back to its original size. The calculation is `down(silu(gate(x)) * up(x))`.

| Matrix | Rows × columns | Example |
| --- | --- | --- |
| Input and result | tokens × size | 2 × 2 |
| Gate and up weights | size × inner | 2 × 3 |
| Gate, up and mixed values | tokens × inner | 2 × 3 |
| Down weights | inner × size | 3 × 2 |

`Grid2` takes the width first, then the height. The library's `multiply` is a general matrix multiplication. It lacks the hardware-specific tuning of a vendor library.

```ts {file="main.ts" entry="main" result="compiles"}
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

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) { return; }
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
}
```

## Read the result

The program returns immediately if no GPU is available. Otherwise each `await` waits for the requested values and copies them to the host. Inspect `positive` and `result` after the reads. The program prints nothing.

ReLU gives `[1, 2, 0, 0.5]`. The layer uses the original input. Its first row is approximately `[3.655293, 8.209017]` and its second is `[1.495303, 1.0707468]`. Read the flat result at `row * 2 + column`.

To choose an activation at the call site, add an input `activate: (x: float32) => float32` to `forward` and use `(g, u) => activate(g) * u` in `zip`. Pass `silu` for SwiGLU or `relu` for a gated ReLU layer. Each call supplies a function the compiler can identify before the kernel runs.
