import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { type Facts, sameFact } from "./facts.js";

class Row<V> implements ImplicitlyCopyable {
    readonly before: Id<V> | null;
    readonly now: Id<V> | null;

    constructor(before: Id<V> | null, now: Id<V> | null) {
        this.before = before;
        this.now = now;
    }

    changed(): boolean {
        return !sameFact<V>(this.before, this.now);
    }
}

// What is different now from the facts at a mark, for the keys that do not end before `outside`. Two paths from one mark have the same facts if their deltas are the same.
export class Delta<K, V> {
    private keys: PairIndex;
    private rows: List<Row<V>>;
    private changed: uint32;
    private readonly outside: uint32;

    constructor(facts: Facts<K, V>, mark: uint32, outside: uint32) {
        this.keys = new PairIndex();
        this.rows = createList<Row<V>>();
        this.changed = 0;
        this.outside = outside;
        for (let index = mark; index < facts.mark(); index += 1) {
            const change = facts.changeAt(index);
            if (facts.gone(change.slot, outside)) {
                continue;
            }
            const key = change.key;
            if (this.keys.insert(key.position, 0, rowCount(this.rows)) !== null) {
                continue;
            }
            // The first change of a key remembers its value at the mark.
            const row = new Row<V>(change.before, facts.get(key));
            if (row.changed()) {
                this.changed += 1;
            }
            appendRow(this.rows, row);
        }
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    // Whether the facts are the same as when the log had this length, which is when the delta was taken or checked last.
    holds(facts: Facts<K, V>, since: uint32): boolean {
        for (let index = since; index < facts.logged(); index += 1) {
            const change = facts.loggedAt(index);
            if (facts.gone(change.slot, this.outside)) {
                continue;
            }
            const known = this.keys.lookup(change.key.position, 0);
            if (known === null) {
                return unchanged(facts, index, this);
            }
            if (!sameFact<V>(rowAt(this.rows, known).now, facts.get(change.key))) {
                return false;
            }
        }
        return true;
    }

    matches(facts: Facts<K, V>, change: uint32, first: mut<PairIndex>): boolean {
        const row = facts.loggedAt(change);
        if (facts.gone(row.slot, this.outside)) {
            return true;
        }
        const known = this.keys.lookup(row.key.position, 0);
        if (known === null && first.insert(row.key.position, 0, 0) !== null) {
            return true;
        }
        const value: Id<V> | null = known === null ? row.before : rowAt(this.rows, known).now;
        return sameFact<V>(value, facts.get(row.key));
    }

    same(other: Delta<K, V>): boolean {
        if (this.changed !== other.changed) {
            return false;
        }
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            const row = rowAt(this.rows, position);
            if (!row.changed()) {
                continue;
            }
            const known = other.keys.lookup(this.keys.leftAt(position), 0);
            if (known === null || !sameFact<V>(rowAt(other.rows, known).now, row.now)) {
                return false;
            }
        }
        return true;
    }

    // The facts are those at the mark.
    apply(facts: mut<Facts<K, V>>): void {
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            const row = rowAt(this.rows, position);
            if (row.changed()) {
                facts.set(new Id<K>(this.keys.leftAt(position)), row.now);
            }
        }
    }
}

// Changes followed by their undo are invisible to a cached input. For a
// loop compare all premises. For a suspended edge use its projected delta.
export function unchanged<K, V>(facts: Facts<K, V>, since: uint32, delta: Delta<K, V> | null): boolean {
    let first = new PairIndex();
    for (let index = since; index < facts.logged(); index += 1) {
        if (delta !== null) {
            if (!delta.matches(facts, index, first)) {
                return false;
            }
        } else {
            const change = facts.loggedAt(index);
            if (first.insert(change.key.position, 0, 0) !== null) {
                continue;
            }
            if (!sameFact<V>(change.before, facts.get(change.key))) {
                return false;
            }
        }
    }
    return true;
}
