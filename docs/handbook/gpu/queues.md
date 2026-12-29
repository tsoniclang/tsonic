---
title: "Queues and several devices"
description: "Use marks to order two queues, replay a sequence of operations and split a calculation across devices."
spec: ["GPU.md", "RESOURCES.md"]
---

## Order two queues

A device starts with one queue. Create another with `gpu.queue()`. Their work can overlap. In this example the second queue copies new input while the first fills a different buffer. The first queue waits for the mark before touching the copied input.

```ts {file="overlap.ts" result="compiles"}
import { type Buffer, type Gpu, type Queue } from "gpu:core";

export function overlap(
    gpu: Gpu,
    second: Queue,
    next: Buffer<float32>,
    values: Buffer<float32>,
    fresh: float32[]
): void {
    // copies while the first queue calculates
    second.write(next, fresh.slice(0));
    const ready = second.mark();
    gpu.each(values.count, at => at.set(values, float32(at.index)));
    // later work of the first queue waits for the copy
    gpu.after(ready);
    gpu.each(next.count, at => {
        const cells = at.cells(next);
        cells.store(at.index, cells.load(at.index) + 1);
    });
}
```

`gpu.after(ready)` orders later work without blocking the host. To wait on the host, use `await ready.reached()`. With `timing` support, `await first.until(ready)` gives the time between two marks on the same device in nanoseconds.

## Record repeated work

If `gpu.has("recording")` holds, `gpu.record` takes a function that submits a sequence of runs and copies to the queue it receives. Keep its result in `steps`. Each `gpu.replay(steps)` submits the sequence on that device. The recording retains the captured values and storage it needs. Keep the recorded operations on one queue. Put marks, host waits and reads outside the recording. Replay on a queue of the same device.

## Divide the input

Each device has its own memory. Use `buffer.copyTo(other)` for a copy between devices. Direct transfer depends on the hardware. In the example each device handles at most one input list. The second loop gathers the results in device order.

```ts {file="devices.ts" result="compiles"}
import { Gpu, type Buffer } from "gpu:core";

export async function onAll(parts: owned<float32[][]>): Task<float32[]> {
    const devices = await Gpu.all();
    let buffers: Buffer<float32>[] = [];
    for (let i: uint32 = 0; i < devices.len() && i < parts.len(); i += 1) {
        const values = devices[i].buffer<float32>(parts[i].slice(0));
        devices[i].each(values.count, at => {
            const cells = at.cells(values);
            cells.store(at.index, cells.load(at.index) * 2);
        });
        buffers.push(values);
    }
    let result: float32[] = [];
    for (let i: uint32 = 0; i < buffers.len(); i += 1) {
        const buffer = buffers[i];
        for (const value of await buffer.read()) {
            result.push(value);
        }
    }
    return move(result);
}
```

With no devices this function returns an empty list. With more input lists than devices it processes only the first lists. Schedule another round to process any remainder.
