---
title: "Pointers and allocators"
description: "Keep storage alive while using a raw address and match allocations to their owner."
spec: ["lld/30-memory.md"]
---

## Take an address

Install `@tsonic/pointers` for Mojo. Use a [slice](../collections/slices.md)
when the compiler should track the lifetime of a view. A raw pointer
carries no loan. Every operation has a condition for you to establish.

```ts {file="main.ts" target="mojo" entry="main" result="compiles"}
import { pointer } from "@tsonic/pointers";

export function main(): void {
    let values: int32[] = [10, 20, 30];
    const base = unsafe(() => pointer(values.slice(1)));
    const last = unsafe(() => base.offset(1));
    unsafe(() => last.write(42));
    const answer = unsafe(() => last.read());
    if (values[2] !== answer) {
        throw new Error("Unexpected value");
    }
}
```

The slice starts at the second element. The offset counts elements, so
`last` addresses the third. Reading `values[2]` after the last pointer
operation keeps the owner in use. Keep the allocation alive, stationary
and at its original capacity for the whole time.

Stay within the allocation or one element past its end. Never dereference
that end address or an empty view. Read only initialized, aligned elements.
A write needs exclusive access to the whole element. These operations
stay unchecked even with `--test`.

## Supply an allocator

`Heap<T>` uses the system heap. An `Allocator<T>` supplies `allocate(count)`
and `release(first, count)`. Count elements of the plain type `T`.
A successful allocation must stay aligned and separate from other live
blocks even if the allocator moves. Release it once with its original
address, count and allocator. Never use a released block.

`AllocatedList<T, A>` and `AllocatedBox<T, A>` own their allocator.
Acknowledge its contract when constructing either container. The list
starts empty. Its `slice()` lends only the initialized prefix. End that
loan before growing the list. A box holds one initialized value and
provides `read()` and `write(value)`. Each container releases its final
block before releasing the allocator.
