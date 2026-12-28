import { Plain } from "lang:capabilities";
import { drop } from "lang:classes";
import { unsafe } from "lang:unsafe";
import { AllocatedBox, AllocatedList, Allocator, Heap, Pointer } from "@tsonic/pointers";

class Point implements Plain {
    x: int32;
    y: int32;
    constructor(x: int32, y: int32) {
        this.x = x;
        this.y = y;
    }
}

type Entry = { point: Point, index: uint32 };

class Counted implements Allocator<Entry> {
    heap: Heap<Entry>;
    tally: Heap<uint32>;
    freed: Pointer<uint32>;

    constructor() {
        this.heap = new Heap<Entry>();
        this.tally = new Heap<uint32>();
        this.freed = this.tally.allocate(1);
        unsafe(() => this.freed.write(0));
    }

    allocate(count: uint32): Pointer<Entry> {
        return this.heap.allocate(count);
    }

    release(first: Pointer<Entry>, count: uint32): void {
        const n = unsafe(() => this.freed.read());
        unsafe(() => this.freed.write(10 * n + count));
        unsafe(() => this.heap.release(first, count));
    }

    @drop
    close(this: mut<Counted>): void {
        unsafe(() => this.tally.release(this.freed, 1));
    }
}

function useBoth(heap: Counted): void {
    let items = unsafe(() => new AllocatedList<Entry, Counted>(heap));
    items.push({point: new Point(1, 2), index: 3});
    items.reserve(2);
    items.reserve(1);
    let box = unsafe(() => new AllocatedBox<Entry, Counted>(items.slice()[0], heap));
    if (box.read().point.y !== 2) throw new Error("copy");
    box.write({point: new Point(4, 5), index: 6});
    if (box.read().index !== 6 || items.slice()[0].index !== 3) throw new Error("box");
}

export function main(): void {
    const heap = new Counted();
    useBoth(heap);
    if (unsafe(() => heap.freed.read()) !== 113) throw new Error("release counts");
}
