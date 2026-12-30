---
title: "Plain values, vectors and numbers"
description: "Choose element types for device storage. Calculate with vectors and combine the partial results of a wave."
spec: ["GPU.md", "VALUES.md", "GENERICS.md", "OWNERSHIP.md"]
---

## Choose a plain element

Every bit pattern of a `Plain` type represents a value. Numbers, numeric vectors, records and fixed arrays of plain elements can go in buffers or shared memory. A value class declares `implements Plain` and needs plain fields, no identity, no loans and no cleanup. Booleans and unions can be locals or captures but cannot be buffer elements. The layout of a class or record belongs to the target. Use numbers or fixed arrays with an agreed layout when exchanging binary data with another program.

The `Plain` bound alone gives no permission to copy. A [generic function](kernels.md#pass-a-function-through-a-wrapper) that silently copies a value needs `Copy` too. Here the fields of `Body` are all `float32`, so the record can be stored and copied.

```ts {file="force.ts" result="compiles"}
import { type Buffer, type Gpu } from "gpu:core";

type Body = { x: float32, y: float32, mass: float32 };

export function pull(
    gpu: Gpu,
    bodies: Buffer<Body>,
    force: Buffer<float32>
): void {
    gpu.each(bodies.count, at => {
        const all = at.read(bodies);
        const me = all[at.index];
        let sum: float32 = 0;
        for (const other of all) {
            const dx = other.x - me.x;
            const dy = other.y - me.y;
            sum += other.mass / (dx * dx + dy * dy + 0.01);
        }
        at.set(force, sum);
    });
}
```

## Store a small number

`float16` has more fraction bits than `bfloat16`. The latter has the exponent width of `float32`. Neither is the default for a decimal literal. Choose the type in the declaration or convert to it explicitly. A kernel can load a small number, calculate in `float32` and round the result for storage.

```ts sketch
import { bfloat16 } from "lang:numbers";

gpu.each(weights.count, at => {
    // weights: Buffer<bfloat16>
    const wide = float32(at.read(weights)[at.index]);
    at.set(out, bfloat16(wide * scale));
});
```

The input here holds `bfloat16` values. Use a `float32` scale and a separate `bfloat16` output buffer. Check [feature support](errors.md#check-a-feature) before launching.

## Combine vectors

`Vector<T, N>` applies arithmetic to `N` numbers at once. Use `sum`, `dot`, `min` and `max` for numeric operations, `less` and `choose` for selection, and `cast` for conversion. Vectors work on the CPU as well.

The next example multiplies four pairs at each index. Each thread sums its vector. One lane per [wave](groups.md#work-within-a-wave) adds the wave's sum to the same zeroed element. Use devices with `waves` and `atomicFloat`. Supply buffers of equal length for `a` and `b`.

```ts {file="dot.ts" result="compiles"}
import { type Buffer, type Gpu } from "gpu:core";
import { type Vector } from "@tsonic/simd";

// Dot product: four numbers at once, one sum for each wave, one atomic
// addition for each wave.
export function dot(
    gpu: Gpu,
    a: Buffer<Vector<float32, 4>>,
    b: Buffer<Vector<float32, 4>>,
    total: Buffer<float32>
): void {
    gpu.each(a.count, at => {
        const product = at.read(a)[at.index] * at.read(b)[at.index];
        const sum = at.wave.sum(product.sum());
        if (at.wave.lane === 0) {
            at.cells(total).add(0, sum);
        }
    });
}
```

## Use mathematical functions

The `gpu:math` module supplies functions such as `sqrt`, `exp`, `log`, `sin`, `cos`, `tanh`, `pow`, `fma`, `floor`, `abs`, `min` and `max` for host and device calculations. The last digits can differ between devices. The order of atomic additions in the dot product can also affect the final rounded sum.
