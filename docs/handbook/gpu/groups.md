---
title: "Grids, groups and waves"
description: "Choose the shape of a launch. Share a tile within a group and place barriers where all its threads can reach them."
spec: ["GPU.md", "BOUNDARIES.md"]
---

## Choose a grid

A grid contains groups of equal size. Each group runs threads. The hardware executes sets of threads in step. Each such set is a wave and a thread's place in it is its lane. Different groups may run in any order.

| Call | Work |
| --- | --- |
| `gpu.each(count, kernel)` | One invocation per index |
| `gpu.eachPlane(width, height, kernel)` | One per point of a plane |
| `gpu.eachSpace(width, height, depth, kernel)` | One per point of a volume |
| `gpu.run(grid, kernel)` | Every thread of every group in an explicit grid |

For the first three calls the device chooses the groups. Use `run` for work that needs complete groups. Construct a grid with `line(groups, threads)`, `plane(groupsX, groupsY, threadsX, threadsY)` or `space` with three group counts followed by three thread counts. Check `gpu.limits`. An invalid grid raises an error at launch.

`at.index` counts across the run starting at zero, with x changing fastest, then y, then z. `at.global` gives the three coordinates. `at.group` locates the group and `at.thread` locates the thread within it. `at.grid.groups` and `at.grid.threads` give the dimensions. Coordinates and counts are `uint32` values.

## Multiply two matrices in tiles

Use square matrices whose side length is a positive multiple of 32. Supply separate output storage and one element per matrix position in each buffer. Each group needs 1,024 threads. Check the group and shared storage limits before using this shape. The two calls to `at.shared` give separate arrays for each group. Their initial contents are unspecified.

```ts {file="tiles.ts" result="compiles"}
import { plane, type Buffer, type Gpu } from "gpu:core";

const tile: uint32 = 32;
const cells: uint32 = tile * tile;

// Multiplies two square matrices in tiles. The size is a multiple of 32.
export function multiply(
    gpu: Gpu,
    a: Buffer<float32>,
    b: Buffer<float32>,
    c: Buffer<float32>,
    size: uint32
): void {
    gpu.run(plane(size / tile, size / tile, tile, tile), at => {
        const left = at.shared<float32, cells>();
        const right = at.shared<float32, cells>();
        const x = at.thread.x;
        const y = at.thread.y;
        const row = at.global.y;
        const column = at.global.x;
        let sum: float32 = 0;
        for (let k: uint32 = 0; k < size; k += tile) {
            left.store(y * tile + x, at.read(a)[row * size + k + x]);
            right.store(y * tile + x, at.read(b)[(k + y) * size + column]);
            at.barrier();
            for (let i: uint32 = 0; i < tile; i += 1) {
                sum += left.load(y * tile + i) * right.load(i * tile + x);
            }
            at.barrier();
        }
        at.cells(c).store(row * size + column, sum);
    });
}
```

Each thread loads one element of each tile. The first barrier makes the writes visible before any thread reads another thread's element. The second prevents overwriting the tile while another thread is still reading it.

A local array belongs to one thread. A call site of `at.shared<T, N>()` supplies one shared allocation per group. For a size determined on the host, create `const room = gpu.room<float32>(count);` and use `at.shared(room)` in the kernel.

## Reach the same barrier

A condition on a group coordinate or a captured number can select whole groups. A condition on the local thread coordinate can split a group. This fragment gives `KERNEL04` because only eight of 64 threads would reach the barrier.

```ts sketch
gpu.run(line(4, 64), at => {
    // KERNEL04: threads of one group can decide differently
    if (at.thread.x < 8) { at.barrier(); }
});
```

Keep the barrier outside a varying condition. Include early returns, loop exits and calls to helpers when checking the path. The acknowledgement `unsafe(() => at.barrier())` makes the caller responsible for proving that all threads reach that wait. If this is wrong, the group can hang.

The group operations `at.sum`, `at.min`, `at.max`, `at.scan` and `at.from` include a barrier. A group cannot wait for another group. `at.fence()` orders one thread's writes for other groups. It does not wait for them to finish.

## Work within a wave

Check `gpu.has("waves")`. Use `at.wave.size` for the width, `at.wave.index` for the wave within the group and `at.wave.lane` for the current lane. The participating lanes receive the result.

| Wave operation | Result |
| --- | --- |
| `sum`, `min`, `max`, `and`, `or` | A combined value |
| `scan(value)` | Sum of the values in preceding lanes |
| `any(test)`, `all(test)` | Whether any or all lanes satisfy the condition |
| `votes(test)` | A `uint64` with one bit per lane |
| `from(value, lane)`, `first(value)` | A value from one lane |
| `up`, `down`, `swap` | A neighbour's value determined by an offset or mask |
| `join(value, combine)` | A reduction using a function you supply |
