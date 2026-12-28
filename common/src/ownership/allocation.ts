import { UnsafeCell, enclose } from "lang:cell";
import { Block, allocate, put, read, end } from "lang:storage";
import { drop } from "lang:classes";
import { unsafe } from "lang:unsafe";

// The enclosing control keeps this slot in an interior cell. Its last
// strong release retires the value. A failed control allocation instead
// ends the still-live slot as part of unwinding the constructor.
export class Slot<T> {
    private data: Block<T>;
    private live: boolean;

    constructor(value: owned<T>) {
        this.data = allocate<T>(1);
        this.live = false;
        unsafe(() => put(this.data, 0, move(value)));
        this.live = true;
    }

    get(): borrow<T, this> {
        if (!this.live) throw new Error("The slot is empty");
        return unsafe(() => read(this.data, 0));
    }

    retire(this: mut<Slot<T>>): void {
        if (!this.live) return;
        this.live = false;
        unsafe(() => end(this.data, 0));
    }

    @drop close(this: mut<Slot<T>>): void {
        this.retire();
    }
}

// Weak operations touch only the two counts. Only a strong claim can
// inspect the slot. Its last release excludes all future inspections.
export class Control<T, C> {
    readonly strong: C;
    readonly weak: C;
    readonly slot: UnsafeCell<Slot<T>>;

    constructor(value: owned<T>, strong: owned<C>, weak: owned<C>) {
        this.strong = move(strong);
        this.weak = move(weak);
        this.slot = enclose(new Slot<T>(move(value)));
    }
}
