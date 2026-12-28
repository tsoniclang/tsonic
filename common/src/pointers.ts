import { attr, native } from "lang:attributes";
import { Plain, ThreadBound } from "lang:capabilities";
import { drop } from "lang:classes";
import { unsafe } from "lang:unsafe";
import { type Pointer, heapAllocate, freeBlock, copyPrefix } from "platform:pointers";
import { byteAlignment, byteSize } from "platform:words";
import { mappedAddress } from "platform:volatile";
export { Pointer } from "platform:pointers";
export { readVolatile, writeVolatile } from "platform:volatile";

const lastAddress: uint64 = 0xffff_ffff_ffff_ffff;

function requireAddress(address: uint64): void {
    if (address === 0) throw new Error("A mapped address cannot be zero");
}

attr(native({ requires: { text: "Supply a mapped address aligned for T and permitted for the intended access. Keep the mapping live and stationary through every use of the pointer and its derivatives." } }));
export function pointerAt<T extends Plain>(address: uint64): Pointer<T> {
    requireAddress(address);
    const bytes = unsafe(() => mappedAddress(address));
    return bytes.cast<T>();
}

attr({
    constructor: native({ requires: { text: "Supply the virtual address and byte length of a mapped range. Permit address recovery and keep the entire range mapped and stationary through every use of the region and its pointers." } })
});
export class MappedRegion implements ThreadBound {
    private readonly address: uint64;
    private readonly byteLength: uint64;

    constructor(address: uint64, byteLength: uint64) {
        requireAddress(address);
        if (byteLength !== 0 && byteLength - 1 > lastAddress - address) {
            throw new Error("Mapped range exceeds the address space");
        }
        this.address = address;
        this.byteLength = byteLength;
    }

    at<T extends Plain>(offset: uint64): Pointer<T> {
        if (offset > this.byteLength || byteSize<T>() > this.byteLength - offset) {
            throw new Error("Access outside the mapped region");
        }
        if (offset > lastAddress - this.address) throw new Error("Mapped address overflow");
        const start = this.address + offset;
        if (start % byteAlignment<T>() !== 0) throw new Error("Misaligned mapped address");
        return unsafe(() => pointerAt<T>(start));
    }
}

attr(native({ runtime: "pointer.address", types: [{ takes: "any" }], fails: false, reenters: false, thread: "any", requires: { text: "Keep the source live and stationary through the last raw access and respect the bounds and access rights of the slice." } }), { source: native({ escapes: "no", writes: ["none", "none"] }) });
export declare function address<T extends Plain>(source: mut<Slice<T>>): Pointer<T>;
attr(native({ runtime: "pointer.view", types: [{ takes: "any" }], fails: false, reenters: false, thread: "any", requires: { text: "Keep the initialized prefix readable and unchanged for the loan." } }), { first: native({ escapes: "result" }) });
declare function view<T extends Plain>(first: Pointer<T>, count: uint32): borrow<Slice<T>, first>;
attr(native({ runtime: "pointer.edit", types: [{ takes: "any" }], fails: false, reenters: false, thread: "any", requires: { text: "Keep exclusive access to the live initialized range for the loan." } }), { first: native({ escapes: "result", writes: ["none", "none"] }) });
declare function edit<T extends Plain>(first: mut<Pointer<T>>, start: uint32, count: uint32): mut<Slice<T>, first>;

attr({
    release: native({ requires: { text: "Return the first address and count from this allocator once, with no future access." } })
});
export interface Allocator<T extends Plain> {
    allocate(count: uint32): Pointer<T>;
    release(first: Pointer<T>, count: uint32): void;
}

attr({
    release: native({ requires: { text: "Return the first address and count from this allocator once, with no future access." } })
});
export class Heap<T extends Plain> implements Allocator<T> {
    allocate(count: uint32): Pointer<T> {
        return heapAllocate<T>(count);
    }

    release(first: Pointer<T>, count: uint32): void {
        unsafe(() => freeBlock<T>(first, count));
    }
}

attr({
    constructor: native({ requires: { text: "The allocator supplies exclusive, stable, aligned blocks or throws without invalidating earlier allocations. Release of a valid block succeeds." } })
});
export class AllocatedList<T extends Plain, A extends Allocator<T>> {
    private allocator: borrow<A, allocator>;
    private first: Pointer<T>;
    private capacity: uint32;
    private length: uint32;

    constructor(allocator: A) {
        this.allocator = allocator;
        this.first = heapAllocate<T>(0);
        this.capacity = 0;
        this.length = 0;
    }

    count(): uint32 {
        return this.length;
    }

    reserve(this: mut<AllocatedList<T, A>>, count: uint32): void {
        if (count <= this.capacity) return;
        const next = this.allocator.allocate(count);
        const old = this.first;
        const size = this.capacity;
        if (this.length !== 0) unsafe(() => copyPrefix<T>(next, old, this.length));
        this.first = next;
        this.capacity = count;
        if (size !== 0) unsafe(() => this.allocator.release(old, size));
    }

    add(this: mut<AllocatedList<T, A>>, value: T): void {
        if (this.length === this.capacity) {
            if (this.length === 4294967295) throw new Error("The list is too large");
            const next: uint32 = this.capacity === 0 ? 1
                : this.capacity > 2147483647 ? 4294967295 : this.capacity * 2;
            this.reserve(next);
        }
        const slot = unsafe(() => this.first.offset(int64(this.length)));
        unsafe(() => slot.write(value));
        this.length += 1;
    }

    slice(): borrow<Slice<T>, this> {
        return unsafe(() => view<T>(this.first, this.length));
    }

    slice(this: mut<AllocatedList<T, A>>, start: uint32): mut<Slice<T>, this> {
        if (start > this.length) throw new Error("Slice start exceeds list length");
        return unsafe(() => edit<T>(this.first, start, this.length - start));
    }

    pop(this: mut<AllocatedList<T, A>>): T | null {
        if (this.length === 0) return null;
        this.length -= 1;
        const last = unsafe(() => this.first.offset(int64(this.length)));
        return unsafe(() => last.read());
    }

    clear(this: mut<AllocatedList<T, A>>): void {
        this.length = 0;
    }

    @drop
    close(this: mut<AllocatedList<T, A>>): void {
        if (this.capacity !== 0) unsafe(() => this.allocator.release(this.first, this.capacity));
    }
}

attr({
    constructor: native({ requires: { text: "The allocator supplies exclusive, stable, aligned blocks or throws without invalidating earlier allocations. Release of a valid block succeeds." } })
});
export class AllocatedBox<T extends Plain, A extends Allocator<T>> {
    private allocator: borrow<A, allocator>;
    private first: Pointer<T>;

    constructor(value: T, allocator: A) {
        this.allocator = allocator;
        this.first = this.allocator.allocate(1);
        unsafe(() => this.first.write(value));
    }

    read(): T {
        return unsafe(() => this.first.read());
    }

    write(this: mut<AllocatedBox<T, A>>, value: T): void {
        unsafe(() => this.first.write(value));
    }

    @drop
    close(this: mut<AllocatedBox<T, A>>): void {
        unsafe(() => this.allocator.release(this.first, 1));
    }
}
