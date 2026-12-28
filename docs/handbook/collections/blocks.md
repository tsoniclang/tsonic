---
title: "Blocks and cells"
description: "Build a one-slot container and a counter. Keep raw access inside the class that can prove when each operation is valid."
spec: ["lld/26-public-contracts.md", "lld/03-ownership.md"]
---

## Own one slot

A [list](lists.md) tracks its live elements for you. Use `Block<T>` when
your container has its own layout or needs empty positions between live
values. `allocate<T>(1)` creates storage for one value. It starts empty.

This container accepts one string. Its caller can take the string once
or let the container release it.

```ts {file="slot.ts" call="readOnce()" gives='"North"'}
import { Block, allocate, put, take, end } from "lang:storage";
import { drop } from "lang:classes";
import { unsafe } from "lang:unsafe";

class Slot {
    private data: Block<string>;
    private live: boolean;

    constructor(text: owned<string>) {
        this.data = allocate<string>(1);
        this.live = false;
        unsafe(() => put(this.data, 0, move(text)));
        this.live = true;
    }

    remove(this: mut<Slot>): string {
        if (!this.live) { throw new Error("Empty slot"); }
        this.live = false;
        return unsafe(() => take(this.data, 0));
    }

    @drop close(this: mut<Slot>): void {
        if (this.live) {
            this.live = false;
            unsafe(() => end(this.data, 0));
        }
    }
}

export function readOnce(): string {
    let parcel = new Slot("North");
    return parcel.remove();
}
```

The only position is zero. `put` needs an empty slot. `take` transfers
a live value to the caller and leaves the slot empty. `end` starts its
cleanup instead. Clear the flag first so a failed cleanup cannot lead to
a second release. The empty block releases its storage when the field ends.

For a larger block, record every successful insertion before another
operation can fail. End every live slot on every exit, including an exit
during construction. `read` and `edit` lend a live slot. Keep it at the
same address until its last loan ends. Do not store a value that still
requires an explicit `@finish` call.

## Change private state on one thread

Use `Cell` from `common:cell` for ordinary replacement. A library that
needs its own operation can store a value in `UnsafeCell`. This counter
returns the previous number. The whole change runs on one thread with
no callback or suspension.

```ts {file="local.ts" call="second()" gives="1"}
import { ThreadBound } from "lang:capabilities";
import { UnsafeCell, enclose, inspect, access } from "lang:cell";
import { replace } from "lang:storage";
import { unsafe } from "lang:unsafe";

class Counter implements ThreadBound {
    private readonly data: UnsafeCell<uint32>;
    constructor() { this.data = enclose<uint32>(0); }

    next(): uint32 {
        const n: uint32 = unsafe(() => inspect(this.data));
        return replace(unsafe(() => access(this.data)), n + 1);
    }
}

export function second(): uint32 {
    const counter = new Counter();
    counter.next();
    return counter.next();
}
```

`inspect` lends the number for reading. Copying the number ends the need
for that loan before `access` grants exclusive access. No loan leaves
`next`. When a method already has exclusive access to the cell, use
`exclusive` from `lang:cell` to borrow its contents without a raw call.

## Allocate numbers atomically

For ordinary code, use [`Atomic`](../concurrency/atomic.md). A library can
also use `Word` from `lang:atomic`. This counter only assigns numbers.
It publishes no other data. The relaxed order is enough.

```ts {file="tickets.ts" call="second()" gives="11"}
import { Word, init, fetchAdd } from "lang:atomic";

class Tickets {
    private readonly next: Word<uint32>;
    constructor() { this.next = init<uint32>(10); }
    issue(): uint32 { return fetchAdd<uint32, 0>(this.next, 1); }
}

export function second(): uint32 {
    const tickets = new Tickets();
    tickets.issue();
    return tickets.issue();
}
```

`fetchAdd` returns the old number and adds one in a single step.
A `uint32` wraps after 4,294,967,295. Reusing numbers after wraparound
would be wrong for a permanent identifier.

The second type argument sets the order at compile time. The codes are
0 for relaxed, 1 for acquire, 2 for release, 3 for acquire and release,
and 4 for sequential consistency. Use only atomic operations to access
the word. An atomic counter alone gives no exclusive access to a block.
Use a [mutex](../concurrency/locks.md) when a change must protect other data.
