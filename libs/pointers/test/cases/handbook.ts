import { Mutex } from "common:mutex";
import { drop } from "lang:classes";

import { unsafe } from "lang:unsafe";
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
    list.reserve(2);
    let other = unsafe(() => new AllocatedList<int32, Arena>(arena));
    other.reserve(2);
    other.push(7);
    const items = list.slice();
    if (items[0] + items[1] !== 42 || other.slice()[0] !== 7) {
        throw new Error("Lost an element");
    }
}
