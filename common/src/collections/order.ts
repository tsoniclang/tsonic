// Links are one-based. A live chain points towards earlier insertions.
// A link to the same row is an empty slot, never an item of a chain.
class Slot {
    readonly hash: uint32;
    next: uint32;

    constructor(hash: uint32, next: uint32) {
        this.hash = hash;
        this.next = next;
    }
}

export class Order {
    private heads: uint32[];
    private slots: Slot[];
    private live: uint32;

    constructor() {
        this.heads = [];
        this.slots = [];
        this.live = 0;
    }

    count(): uint32 { return this.live; }
    span(): uint32 { return this.slots.count; }

    private bucket(hash: uint32): uint32 {
        return hash & (this.heads.count - 1);
    }

    private candidate(hash: uint32, first: uint32): uint32 {
        let link = first;
        while (link !== 0) {
            const index = link - 1;
            if (this.slots[index].hash === hash) return link;
            link = this.slots[index].next;
        }
        return 0;
    }

    first(hash: uint32): uint32 {
        if (this.live === 0) return 0;
        return this.candidate(hash, this.heads[this.bucket(hash)]);
    }

    // Continue a lookup after the full hash matched but the key did not.
    following(link: uint32): uint32 {
        const index = link - 1;
        const next = this.slots[index].next;
        if (next === link) return 0;
        return this.candidate(this.slots[index].hash, next);
    }

    // Insertion order is independent of both bucket order and chain order.
    next(after: uint32): uint32 {
        for (let i = after; i < this.slots.count; i += 1) {
            if (this.slots[i].next !== i + 1) return i + 1;
        }
        return 0;
    }

    private rebuild(this: mut<Order>): void {
        for (let i: uint32 = 0; i < this.slots.count; i += 1) {
            if (this.slots[i].next === i + 1) continue;
            const bucket = this.bucket(this.slots[i].hash);
            this.slots[i].next = this.heads[bucket];
            this.heads[bucket] = i + 1;
        }
    }

    private grow(this: mut<Order>, requested: uint32): void {
        if (requested <= this.heads.count) return;
        let size: uint32 = 8;
        while (size < requested && size < 2147483648) size *= 2;
        if (size === this.heads.count) return;
        this.heads.clear();
        this.heads.resize(size, 0);
        this.rebuild();
    }

    reserve<T>(this: mut<Order>, rows: mut<T[]>, requested: uint32): void {
        if (requested <= this.live) return;
        const holes = this.slots.count - this.live;
        const total = requested > 4294967295 - holes ? uint32(4294967295) : requested + holes;
        this.slots.reserve(total);
        rows.reserve(total);
        this.grow(requested);
    }

    // The caller has proved a miss and staged the new key and owner.
    append(this: mut<Order>, hash: uint32): uint32 {
        if (this.live === this.heads.count) this.grow(this.live + 1);
        const bucket = this.bucket(hash);
        this.slots.add(new Slot(hash, this.heads[bucket]));
        this.heads[bucket] = this.slots.count;
        this.live += 1;
        return this.slots.count;
    }

    // Only the current, occupied position supplied by a successful lookup is valid.
    unlink(this: mut<Order>, link: uint32): void {
        const index = link - 1;
        const next = this.slots[index].next;
        if (next === link) throw new Error("Empty map row");
        const bucket = this.bucket(this.slots[index].hash);
        let cursor = this.heads[bucket];
        if (cursor === link) {
            this.heads[bucket] = next;
        } else {
            while (this.slots[cursor - 1].next !== link) cursor = this.slots[cursor - 1].next;
            this.slots[cursor - 1].next = next;
        }
        this.slots[index].next = link;
        this.live -= 1;
    }

    needsCompaction(): boolean {
        const span = this.slots.count;
        const holes = span - this.live;
        return holes > this.live || (holes !== 0 && span === 4294967295);
    }

    // Move the same rows in both arrays. The tail of rows contains only gaps.
    compact<T>(this: mut<Order>, rows: mut<Slice<T>>): void {
        if (rows.count < this.slots.count) throw new Error("Missing map rows");
        let to: uint32 = 0;
        for (let i: uint32 = 0; i < this.slots.count; i += 1) {
            if (this.slots[i].next === i + 1) continue;
            const bucket = this.bucket(this.slots[i].hash);
            this.heads[bucket] = 0;
            if (to !== i) {
                this.slots.exchange(to, i);
                rows.exchange(to, i);
                this.slots[to].next = 0;
            }
            to += 1;
        }
        while (this.slots.count > to) this.slots.pop();
        this.rebuild();
    }

    clear<T>(this: mut<Order>, rows: mut<T[]>): void {
        for (const slot of this.slots) {
            const bucket = this.bucket(slot.hash);
            this.heads[bucket] = 0;
        }
        this.live = 0;
        this.slots.clear();
        rows.clear();
    }
}
