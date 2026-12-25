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

    changed(): boolean { return !sameFact<V>(this.before, this.now); }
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
            if (facts.gone(change.slot, outside)) continue;
            const key = change.key;
            if (this.keys.insert(key.position, 0, rowCount(this.rows)) !== null) continue;
            // The first change of a key remembers its value at the mark.
            const row = new Row<V>(change.before, facts.get(key));
            if (row.changed()) this.changed += 1;
            appendRow(this.rows, row);
        }
    }

    count(): uint32 { return rowCount(this.rows); }

    // Whether the facts are the same as when the log had this length, which is when the delta was taken or checked last.
    holds(facts: Facts<K, V>, since: uint32): boolean {
        for (let index = since; index < facts.logged(); index += 1) {
            const change = facts.loggedAt(index);
            if (facts.gone(change.slot, this.outside)) continue;
            const known = this.keys.lookup(change.key.position, 0);
            if (known === null) return this.idle(facts, index);
            if (!sameFact<V>(rowAt(this.rows, known).now, facts.get(change.key))) return false;
        }
        return true;
    }

    // The same from a change of a key without a row. The first change of such a key remembers the value that it had.
    private idle(facts: Facts<K, V>, since: uint32): boolean {
        let first = new PairIndex();
        for (let index = since; index < facts.logged(); index += 1) {
            const change = facts.loggedAt(index);
            if (facts.gone(change.slot, this.outside)) continue;
            const known = this.keys.lookup(change.key.position, 0);
            if (known === null && first.insert(change.key.position, 0, 0) !== null) continue;
            const before: Id<V> | null = known === null ? change.before : rowAt(this.rows, known).now;
            if (!sameFact<V>(before, facts.get(change.key))) return false;
        }
        return true;
    }

    same(other: Delta<K, V>): boolean {
        if (this.changed !== other.changed) return false;
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            const row = rowAt(this.rows, position);
            if (!row.changed()) continue;
            const known = other.keys.lookup(this.keys.leftAt(position), 0);
            if (known === null || !sameFact<V>(rowAt(other.rows, known).now, row.now)) return false;
        }
        return true;
    }

    // The facts are those at the mark.
    apply(facts: mut<Facts<K, V>>): void {
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            const row = rowAt(this.rows, position);
            if (row.changed()) facts.set(new Id<K>(this.keys.leftAt(position)), row.now);
        }
    }
}
