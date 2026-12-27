---
title: "Run a first kernel"
description: "Copy four numbers to a GPU, scale each number in a separate thread and read the result on the host."
spec: ["GPU.md", "BOUNDARIES.md"]
---

## Prepare the project

GPU execution is unavailable on macOS, including Apple silicon. Use a supported Linux host with a compatible GPU to run the examples.

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

A GPU is a device that can run many copies of a function in parallel. That function is a **kernel**. The host is the part of the program running on the CPU. It chooses a device, prepares the data and starts the work.

For GPU programs on Linux, [set up Mojo](../mojo/build.md) and install a compatible GPU driver. In the same Pixi workspace, add MAX to supply the native `max.gpu` modules.

```sh
pixi add "max-core==26.8.0"
```

Install the GPU library with `npm install @tsonic/gpu` in your project folder. The library supplies `gpu:core`, `gpu:math` and `gpu:algorithms`.

[JavaScript](../javascript/build.md) compiles the examples and checks the kernels. On this target, `await Gpu.first()` returns `null` and `await Gpu.all()` returns an empty list. The program below reports the missing device before it allocates a buffer.

[C#](../csharp/limits.md) and [Rust](../rust/limits.md) reject GPU imports at compile time. A device check inside the program cannot prevent this error. To share a project, keep the GPU imports in a [Mojo-specific file](../modules/targets.md) and supply a CPU implementation in the common file.

## Multiply each number by three

Save this program in `src/main.ts`. Use the [build command](../command-line/build.md) and the run instructions for your target.

```ts {file="main.ts" entry="main" result="compiles"}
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

    const result = await values.read();      // 3, 6, 9, 12
}
```

The program produces no console output on success. Inspect `result` after the wait. The four elements should be 3, 6, 9 and 12. With no device, this example throws an error before allocating storage.

## Follow the work

1. `await Gpu.first()` gives a device or `null`. To offer a choice, use `await Gpu.all()`. An empty list means that no device is available.
2. `gpu.buffer<float32>` creates a [buffer](buffers.md) from four values. The device owns a separate copy of the data.
3. `gpu.each` schedules the arrow for indices 0 through 3. Each thread uses `at.index` to read and replace its own element. The arrow captures `factor` at the call.
4. The host can continue immediately. `await values.read()` waits for that work and copies the elements back. A failed device check is reported [at the wait](errors.md).

If the program also works without a GPU, handle `null` by calling an ordinary function in that branch. The compiler never substitutes a CPU loop for a launch.
