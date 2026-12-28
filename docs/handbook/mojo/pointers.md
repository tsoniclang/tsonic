---
title: "Pointers and allocators"
description: "Keep storage alive while using a raw address and match allocations to their owner."
spec: ["lld/target-access/30-memory.md"]
---

## Take an address

Install `@tsonic/pointers` for Mojo. Use a [slice](../collections/slices.md)
when the compiler should track the lifetime of a view. A raw pointer
carries no loan. Every operation has a condition for you to establish.

```ts {file="main.ts" target="mojo" entry="main" result="compiles"}
import { unsafe } from "lang:unsafe";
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

`AllocatedList<T, A>` and `AllocatedBox<T, A>` borrow their allocator.
Acknowledge its contract when constructing either container. The list
starts empty. Its `slice()` lends only the initialized prefix. End that
loan before growing the list. A box holds one initialized value and
provides `read()` and `write(value)`. Each container releases its final
block before the allocator can be released.

## Allocate from one block

This arena buys room for eight integers once. Each request advances a
cursor under a lock. Check the remaining room before adding the count.
A failed request leaves the cursor and every previous piece intact.
Two lists can use the arena at the same time because the lock gives each
request a separate piece.

```ts {file="arena.ts" target="mojo" entry="main" result="compiles"}
import { drop } from "lang:classes";
import { unsafe } from "lang:unsafe";
import { Mutex } from "common:mutex";
import {
    AllocatedList, Allocator, Heap, Pointer
} from "@tsonic/pointers";

class Arena implements Allocator<int32> {
    private heap: Heap<int32>;
    private first: Pointer<int32>;
    private used: Mutex<uint32>;

    constructor() {
        this.heap = new Heap<int32>();
        this.used = new Mutex<uint32>(0);
        this.first = this.heap.allocate(8);
    }

    allocate(count: uint32): Pointer<int32> {
        let cursor = this.used.lock();
        if (count > 8 - cursor.value) {
            throw new Error("Arena full");
        }
        const start = int64(cursor.value);
        const piece = unsafe(() => this.first.offset(start));
        cursor.value += count;
        return piece;
    }

    release(first: Pointer<int32>, count: uint32): void {
    }

    @drop
    close(this: mut<Arena>): void {
        unsafe(() => this.heap.release(this.first, 8));
    }
}

export function main(): void {
    const arena = new Arena();
    let list = unsafe(() => new AllocatedList<int32, Arena>(arena));
    list.reserve(2);
    list.push(20);
    list.push(22);
    list.reserve(4);
    let other = unsafe(() => new AllocatedList<int32, Arena>(arena));
    other.reserve(2);
    other.push(7);
    const items = list.slice();
    if (items[0] + items[1] !== 42 || other.slice()[0] !== 7) {
        throw new Error("Lost an element");
    }
}
```

The first reservation takes two elements. Growing the list takes four
more and copies the two live values. Returning the first piece does
nothing. The second list reserves the last two elements. Both lists
keep the arena alive through their final releases. The arena returns all eight
elements to the heap together.
