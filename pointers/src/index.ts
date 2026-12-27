export declare class Pointer<T extends Plain> implements ImplicitlyCopyable {
    offset(delta: int64): Pointer<T>;
    read(): T;
    write(value: T): void;
}

export declare function pointer<T extends Plain>(source: mut<Slice<T>>): Pointer<T>;

declare function heapAllocate<T extends Plain>(count: uint32): Pointer<T>;
declare function freeBlock<T extends Plain>(first: Pointer<T>, count: uint32): void;
declare function copyPrefix<T extends Plain>(target: Pointer<T>, source: Pointer<T>, count: uint32): void;
declare function view<T extends Plain>(first: Pointer<T>, count: uint32): borrow<Slice<T>, first>;
declare function edit<T extends Plain>(first: mut<Pointer<T>>, start: uint32, count: uint32): mut<Slice<T>, first>;

export interface Allocator<T extends Plain> {
    allocate(count: uint32): Pointer<T>;
    release(first: Pointer<T>, count: uint32): void;
}

export class Heap<T extends Plain> implements Allocator<T> {
    allocate(count: uint32): Pointer<T> {
        return heapAllocate<T>(count);
    }

    release(first: Pointer<T>, count: uint32): void {
        unsafe(() => freeBlock<T>(first, count));
    }
}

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
