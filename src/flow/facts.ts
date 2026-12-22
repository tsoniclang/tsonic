import type { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";

export function sameFact<V>(left: Id<V> | null, right: Id<V> | null): boolean {
    if (left === null) return right === null;
    return right !== null && left.same(right);
}

class Change<K, V> implements ImplicitlyCopyable {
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
    private trail: List<Change<K, V>>;

    constructor() {
        this.slots = new PairIndex();
        this.values = createList<Id<V> | null>();
        this.trail = createList<Change<K, V>>();
    }

    mark(): uint32 { return rowCount(this.trail); }
    keyAt(position: uint32): Id<K> { return rowAt(this.trail, position).key; }
    before(position: uint32): Id<V> | null { return rowAt(this.trail, position).before; }

    get(key: Id<K>): Id<V> | null {
        const slot = this.slots.lookup(key.position, 0);
        if (slot === null) return null;
        return rowAt(this.values, slot);
    }

    set(this: mut<Facts<K, V>>, key: Id<K>, value: Id<V> | null): void {
        const previous = this.get(key);
        if (sameFact<V>(previous, value)) return;
        const present = this.slots.lookup(key.position, 0);
        const slot = present === null ? rowCount(this.values) : present;
        if (present === null) {
            this.slots.insert(key.position, 0, slot);
            appendRow(this.values, value);
        } else {
            exchangeRow(this.values, slot, value);
        }
        appendRow(this.trail, new Change<K, V>(key, slot, previous));
    }

    undo(this: mut<Facts<K, V>>, mark: uint32): void {
        if (mark > this.mark()) throw new Error("Flow mark beyond current path");
        while (this.mark() > mark) {
            const change = popRow(this.trail);
            exchangeRow(this.values, change.slot, change.before);
        }
    }
}
