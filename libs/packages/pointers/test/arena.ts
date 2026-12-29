import { drop } from "lang:classes";
import { unsafe } from "lang:unsafe";
import { Allocator, Heap, Pointer } from "@tsonic/pointers";

// One thread uses the next available index stored in the first word.
export class Arena implements Allocator<uint32> {
    private heap: Heap<uint32>;
    private first: Pointer<uint32>;
    private words: uint32;

    constructor(words: uint32) {
        if (words === 0) {
            throw new Error("Missing position word");
        }
        this.words = words;
        this.heap = new Heap<uint32>();
        this.first = this.heap.allocate(words);
        unsafe(() => this.first.write(1));
    }

    used(): uint32 {
        return unsafe(() => this.first.read());
    }

    allocate(count: uint32): Pointer<uint32> {
        const start = this.used();
        if (count > this.words - start) {
            throw new Error("Arena full");
        }
        unsafe(() => this.first.write(start + count));
        return unsafe(() => this.first.offset(int64(start)));
    }

    release(first: Pointer<uint32>, count: uint32): void {}

    @drop
    close(this: mut<Arena>): void {
        unsafe(() => this.heap.release(this.first, this.words));
    }
}
