---
title: "Features and errors"
description: "Distinguish a missing feature at launch from a failure that the host receives when it waits."
spec: ["GPU.md", "BOUNDARIES.md"]
---

## Check a feature

Check `gpu.has("float64")` on the host to choose a calculation before launch. In a kernel, `at.has("float64")` selects a branch while the device code is being prepared. Only the selected branch contributes requirements. A missing required feature raises an error naming it before work starts.

| Feature | Operation |
| --- | --- |
| `float64`, `float16`, `bfloat16`, `int64` | Use the corresponding numeric format on the device. |
| `atomicFloat`, `atomic64` | Use atomic operations on `float32` or 64-bit integers. |
| `waves` | Combine values within a wave. |
| `print` | Query whether native device code can print. The `At` interface has no print method. |
| `timing`, `recording`, `reach` | Time work, replay recorded work or copy directly between devices. |

Inside a kernel, a feature name or explicit failure message must be constant. A value supplied at run time gives `KERNEL06`. An ordinary literal with a decimal point can require `float64` when no other type is requested.

## Wait for a failed run

A single thread that stops can leave other threads waiting at a barrier. Instead, the thread records a failure and continues. An out-of-bounds read gives zero. A bad write leaves the storage alone. Integer division by zero gives zero. The next wait for the work throws the first recorded error with its file and line.

```ts {file="invert.ts" result="compiles"}
import { type Buffer, type Gpu } from "gpu:core";

export async function invert(
    gpu: Gpu,
    values: Buffer<float32>,
    out: Buffer<float32>
): Task<void> {
    gpu.each(values.count, at => {
        const value = at.read(values)[at.index];
        if (value === 0) {
            at.fail("Zero has no inverse");
        }
        at.set(out, 1 / value);
    });
    await gpu.done();       // Reports the error if an input was zero.
}
```

If the input contains a zero, handle the error on the host. Discard the failed run's output. The device can run more work. Use `at.fail` with a constant message for an error particular to your calculation.

## Check an index

The compiler can omit a check when the index is proved to be in range. For example, a matching `Index<N>` proves the bound for an array of length `N`. Only use `unsafe(() => cells.loadAt(i))` if your own invariant proves that `i` is in range at this access. The unchecked call removes that protection.

## Call a native device function

A [native operation](../modules/external.md) needs `"device": true` in its description to be used from a kernel. Keep operations specific to one provider in its native file. Guard the use with a feature test. A host implementation by itself gives no device permission. See the [kernel diagnostics](../reference/errors.md#kernels) for source errors.
