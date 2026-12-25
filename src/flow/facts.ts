import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { Uint32Vector } from "../base/identity/uint32-vector.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";

export function sameFact<V>(left: Id<V> | null, right: Id<V> | null): boolean {
    if (left === null) return right === null;
    return right !== null && left.same(right);
}

export class Change<K, V> implements ImplicitlyCopyable {
    readonly key: Id<K>;
    readonly slot: uint32;
    readonly before: Id<V> | null;

    constructor(key: Id<K>, slot: uint32, before: Id<V> | null) {
        this.key = key;
        this.slot = slot;
        this.before = before;
    }
}

// A rule owns its immutable values. Restoring a fact restores its identity, including absence.
export class Facts<K, V> {
    private slots: PairIndex;
    private values: List<Id<V> | null>;
    // Every change, also one that takes another one back.
    private log: List<Change<K, V>>;
    // The positions in the log of the changes that are in force.
    private trail: Uint32Vector;
    // For each slot the last position in the source at which its key says something.
    private ends: Uint32Vector;

    constructor() {
        this.slots = new PairIndex();
        this.values = createList<Id<V> | null>();
        this.log = createList<Change<K, V>>();
        this.trail = new Uint32Vector(0xffff_ffff);
        this.ends = new Uint32Vector(0xffff_ffff);
    }

    mark(): uint32 { return this.trail.count(); }
    changeAt(position: uint32): Change<K, V> { return rowAt(this.log, this.trail.at(position)); }

    logged(): uint32 { return rowCount(this.log); }
    loggedAt(position: uint32): Change<K, V> { return rowAt(this.log, position); }

    // The keys in the order in which they came.
    count(): uint32 { return rowCount(this.values); }
    keyAt(slot: uint32): Id<K> { return new Id<K>(this.slots.leftAt(slot)); }

    // Nobody asks for the key after this position.
    limit(this: mut<Facts<K, V>>, slot: uint32, end: uint32): void { this.ends.replace(slot, end); }
    gone(slot: uint32, at: uint32): boolean { return this.ends.at(slot) < at; }

    get(key: Id<K>): Id<V> | null {
        const slot = this.slots.lookup(key.position, 0);
        if (slot === null) return null;
        return rowAt(this.values, slot);
    }

    set(this: mut<Facts<K, V>>, key: Id<K>, value: Id<V> | null): void {
        const present = this.slots.lookup(key.position, 0);
        const previous: Id<V> | null = present === null ? null : rowAt(this.values, present);
        if (sameFact<V>(previous, value)) return;
        const slot = present === null ? rowCount(this.values) : present;
        if (present === null) {
            this.slots.insert(key.position, 0, slot);
            appendRow(this.values, value);
            this.ends.append(0xffff_ffff);
        } else exchangeRow(this.values, slot, value);
        this.trail.append(rowCount(this.log));
        appendRow(this.log, new Change<K, V>(key, slot, previous));
    }

    undo(this: mut<Facts<K, V>>, mark: uint32): void {
        if (mark > this.mark()) throw new Error("Flow mark beyond current path");
        while (this.mark() > mark) {
            const position = this.trail.pop();
            const change: Change<K, V> = rowAt(this.log, position);
            const previous = exchangeRow(this.values, change.slot, change.before);
            appendRow(this.log, new Change<K, V>(change.key, change.slot, previous));
        }
    }
}
