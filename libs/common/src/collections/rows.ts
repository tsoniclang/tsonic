import { drop } from "lang:classes";
import { Block, allocate, capacity, read, edit, transfer, put, take, end, replace } from "lang:storage";
import { unsafe } from "lang:unsafe";
import { Key } from "./hash";

// One-based links. A slot cannot be its own predecessor in the live
// chain, so a self predecessor marks a hole on the free chain.
type Link = { previous: uint32; next: uint32; hash: uint32; chain: uint32 };
export type Row<K, V> = { key: K; value: V };
export type Placement = { hash: uint32; chain: uint32 };

export class Rows<K extends Key, V> {
    private data: Block<Row<K, V>>;
    private links: Block<Link>;
    private used: uint32;
    private head: uint32;
    private tail: uint32;
    private free: uint32;

    constructor() {
        this.data = allocate<Row<K, V>>(0);
        this.links = allocate<Link>(0);
        this.used = 0;
        this.head = 0;
        this.tail = 0;
        this.free = 0;
    }

    first(): uint32 {
        return this.head;
    }

    private index(link: uint32): uint32 {
        if (link === 0 || link > this.used) {
            throw new Error("The index is out of range");
        }
        return link - 1;
    }

    next(link: uint32): uint32 {
        const at = this.index(link);
        return unsafe(() => read(this.links, at)).next;
    }

    hash(link: uint32): uint32 {
        const at = this.index(link);
        return unsafe(() => read(this.links, at)).hash;
    }

    chain(link: uint32): uint32 {
        const at = this.index(link);
        return unsafe(() => read(this.links, at)).chain;
    }

    connect(this: mut<Rows<K, V>>, link: uint32, next: uint32): void {
        const at = this.index(link);
        unsafe(() => edit(this.links, at)).chain = next;
    }

    private position(link: uint32): uint32 {
        const at = this.index(link);
        if (unsafe(() => read(this.links, at)).previous === link) {
            throw new Error("The key is not in the map");
        }
        return at;
    }

    row(link: uint32): borrow<Row<K, V>, this> {
        const at = this.position(link);
        return unsafe(() => read(this.data, at));
    }

    change(this: mut<Rows<K, V>>, link: uint32): mut<V, this> {
        const at = this.position(link);
        return unsafe(() => edit(this.data, at)).value;
    }

    assign(this: mut<Rows<K, V>>, link: uint32, value: owned<V>): void {
        const at = this.position(link);
        unsafe(() => edit(this.data, at)).value = move(value);
    }

    reserve(this: mut<Rows<K, V>>, needed: uint32): void {
        const old = capacity(this.data);
        if (needed <= old) {
            return;
        }
        const twice: uint32 = old === 0 ? 8 : old > 2147483647 ? 4294967295 : old * 2;
        const n = twice > needed ? twice : needed;
        let links = allocate<Link>(n);
        let target = allocate<Row<K, V>>(n);
        // The dense path is valid even if reused slots changed the order.
        if (this.free === 0) {
            const count = this.used;
            if (count !== 0) {
                unsafe(() => transfer(target, 0, this.data, 0, count));
            }
        } else {
            let link = this.head;
            while (link !== 0) {
                const at = link - 1;
                unsafe(() => transfer(target, at, this.data, at, 1));
                link = unsafe(() => read(this.links, at)).next;
            }
        }
        if (this.used !== 0) {
            unsafe(() => transfer(links, 0, this.links, 0, this.used));
        }
        this.links = move(links);
        this.data = move(target);
    }

    vacancy(): uint32 {
        return this.free === 0 ? this.used + 1 : this.free;
    }

    append(this: mut<Rows<K, V>>, key: K, value: owned<V>, place: owned<Placement>): void {
        const link = this.vacancy();
        if (link === 0 || link > capacity(this.data)) {
            throw new Error("The index is out of range");
        }
        const at = link - 1;
        const item: Link = { previous: this.tail, next: 0, hash: place.hash, chain: place.chain };
        if (this.free === 0) {
            unsafe(() => put(this.links, at, move(item)));
            this.used = link;
        } else {
            this.free = unsafe(() => read(this.links, at)).next;
            replace(
                unsafe(() => edit(this.links, at)),
                move(item),
            );
        }
        const row: Row<K, V> = { key, value: move(value) };
        unsafe(() => put(this.data, at, move(row)));
        if (this.tail === 0) {
            this.head = link;
        } else {
            unsafe(() => edit(this.links, this.tail - 1)).next = link;
        }
        this.tail = link;
    }

    // Only append, unlink and clear change the live chain, so the tail
    // and each nonzero predecessor name live slots below used.
    private unlink(this: mut<Rows<K, V>>, at: uint32): void {
        const link = at + 1;
        const previous = unsafe(() => read(this.links, at)).previous;
        const next = unsafe(() => read(this.links, at)).next;
        if (previous === 0) {
            this.head = next;
        } else {
            unsafe(() => edit(this.links, previous - 1)).next = next;
        }
        if (next === 0) {
            this.tail = previous;
        } else {
            unsafe(() => edit(this.links, next - 1)).previous = previous;
        }
        const hole: Link = { previous: link, next: this.free, hash: 0, chain: 0 };
        replace(
            unsafe(() => edit(this.links, at)),
            move(hole),
        );
        this.free = link;
    }

    remove(this: mut<Rows<K, V>>, link: uint32): origins<V, this> {
        const at = this.position(link);
        this.unlink(at);
        const { key: retired, value } = unsafe(() => take(this.data, at));
        return move(value);
    }

    private last(this: mut<Rows<K, V>>): void {
        const at = this.tail - 1;
        this.unlink(at);
        // A failing end must not put the row back on the live chain.
        unsafe(() => end(this.data, at));
    }

    private rest(this: mut<Rows<K, V>>, slots: uint32): void {
        // Holes count towards the bound, but only live tails are visited.
        if (slots === 0 || this.tail === 0) {
            return;
        }
        if (slots === 1) {
            this.last();
            return;
        }
        const half = slots / 2;
        try {
            this.rest(half);
        } finally {
            this.rest(slots - half);
        }
    }

    clear(this: mut<Rows<K, V>>): void {
        try {
            while (this.tail !== 0) {
                this.last();
            }
        } finally {
            try {
                if (this.tail !== 0) {
                    this.rest(this.used);
                }
            } finally {
                // A hole still has an initialized link. Empty every slot
                // before the next put or the release of the block.
                while (this.used !== 0) {
                    this.used -= 1;
                    unsafe(() => take(this.links, this.used));
                }
                this.head = 0;
                this.tail = 0;
                this.free = 0;
            }
        }
    }

    @drop close(this: mut<Rows<K, V>>): void {
        this.clear();
    }
}
