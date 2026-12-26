---
title: "Buffers and memory access"
description: "Transfer data, reuse a list, select part of a buffer and coordinate writes to the same element."
spec: ["GPU.md", "OWNERSHIP.md"]
---

## Move data between the host and the device

A `Buffer<T>` is a handle to storage for [plain elements](values.md). Copies refer to the same storage. It remains allocated until all handles and all work using the allocation have finished.

| Operation | Effect |
| --- | --- |
| `gpu.buffer<T>(values)` | Copy from a list, fixed array or slice. |
| `gpu.empty<T>(count)` | Allocate zeroed elements. |
| `buffer.write(values)` | Take a copy of the host data. You can change the original after the call. |
| `buffer.fill(value)` | Write the same value throughout the buffer. |
| `buffer.copyTo(other)` | Copy into another buffer, possibly on another device. |
| `buffer.part(start, count)` | Make a handle to a range without copying its elements. |
| `await buffer.read()` | Wait for earlier work on the queue and return a list. |
| `gpu.staging<T>(count)` | Allocate reusable host storage for frequent transfers. |

For repeated transfers, create staging storage on the same queue as the buffer. Use `store(i, value)` and `load(i)` on the host. Pass the staging storage to `buffer.write` or move it into `buffer.readInto` and await its return. The lengths must match.

To reuse an existing list of the right length, transfer ownership to the read and take back the filled list. The old value is unavailable during the wait.

```ts sketch
values = await buffer.readInto(move(values));
```

Work in one queue proceeds in submission order. Use `await gpu.done()` to wait without copying a result. Use [marks](queues.md) to connect separate queues.

## Choose an access mode

Use `at.read(buffer)` for a read-only slice. Use `at.set(buffer, value)` to write only the element numbered `at.index`. For arbitrary indices or an update in place, use `at.cells(buffer)` with `load(i)` and `store(i, value)`.

During one run, do not combine `at.read` and a write or cell access to the same storage. On the same captured name the compiler reports `KERNEL05`. Overlapping handles can also refer to the same memory. The launch checks them before any thread starts. To update in place, use cells for both the read and the write.

## Count values with atomic additions

Several pixels can have the same value. Two threads that separately load a bin, increment it and store it can lose an increment. A read racing a write can even see a mixture of bits. Start with 256 zeroed bins. Use one atomic addition per pixel.

```ts {file="histogram.ts" result="compiles"}
import { type Buffer, type Gpu } from "gpu:core";

// Counts how often each value occurs. `bins` has 256 elements.
export function histogram(
    gpu: Gpu,
    pixels: Buffer<uint8>,
    bins: Buffer<uint32>
): void {
    gpu.each(pixels.count, at => {
        const value = at.read(pixels)[at.index];
        at.cells(bins).add(uint32(value), 1);
    });
}
```

The operations `add`, `subtract`, `min`, `max`, `and`, `or`, `xor`, `exchange` and `compareExchange` perform an indivisible update and return the previous value. Choose the element type before allocating the buffer.

| Element type | Atomic operations | Required features |
| --- | --- | --- |
| `int32`, `uint32` | All the operations above | No additional feature |
| `int64`, `uint64` | All the operations above | `int64` and `atomic64` |
| `float32` | All except `and`, `or` and `xor` | `atomicFloat` |

A call on another element type, such as an atomic addition on `float16`, gives `KERNEL02`. A supported operation on a device without the required [feature](errors.md#check-a-feature) fails at launch. Ordinary loads and stores do not require an atomic feature.
