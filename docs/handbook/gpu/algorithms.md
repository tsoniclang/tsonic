---
title: "Parallel algorithms"
description: "Choose a library algorithm or combine adjacent values in successive runs to find a maximum."
spec: ["GPU.md", "GENERICS.md"]
---

## Choose an operation

The `gpu:algorithms` module uses the same buffers and kernels as an application. For example, `await max(gpu, values)` returns the largest element of a nonempty numeric buffer when you import `max` from `gpu:algorithms`. Use `Grid2<T>` or `Grid3<T>` for multidimensional storage over a buffer. The product of the dimensions must equal the buffer length.

| Operation | Work |
| --- | --- |
| `map`, `zip` | Write each result into a separate output buffer of the same length as the inputs. |
| `reduce`, `sum`, `min`, `max` | Await a single value. For empty input, `reduce` returns the identity and `sum` returns zero. The tasks from `min` and `max` fail. |
| `scan` | Return a new buffer of inclusive running totals. The first output equals the first input. |
| `filter`, `sort` | Await `filter` for a buffer of matching elements in input order. `sort` returns a new buffer and preserves the order of equal elements. |
| `multiply`, `transpose` | Return a new two-dimensional grid. For multiplication the left width must equal the right height. |

## Reduce a buffer by halves

Start with a nonempty buffer whose length is a power of two. Each thread reads two adjacent elements and writes the larger one to a buffer half as long. The next run uses the smaller buffer. A buffer of eight values takes three runs to reach a single result.

```ts {file="largest.ts" result="compiles"}
import { type Buffer, type Gpu } from "gpu:core";

// One step of a reduction: `to` has half as many elements as `from`.
function halve(
    gpu: Gpu,
    from: Buffer<float32>,
    to: Buffer<float32>,
    join: (a: float32, b: float32) => float32
): void {
    gpu.each(from.count / 2, at => {
        const all = at.read(from);
        at.set(to, join(all[at.index * 2], all[at.index * 2 + 1]));
    });
}

// The largest value. The number of elements is a power of two.
export async function largest(
    gpu: Gpu,
    values: Buffer<float32>
): Task<float32> {
    let from = values;
    while (from.count > 1) {
        const to = gpu.empty<float32>(from.count / 2);
        halve(gpu, from, to, (a, b) => a > b ? a : b);
        from = to;
    }
    const last = await from.read();
    return last[0];
}
```

The host can submit all the runs in order. Only the final read needs a wait. With an odd length the example would omit the last element. Use the library reduction for general lengths or explicitly carry an unmatched value to the next step.
